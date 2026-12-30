import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { PulseShop } from './types'
import type { Context, Entry, Insight } from './types250'

const sources: Record<string, string[]> = {
  wildberries: ['Сводка WB', 'Детализация WB'],
  ozon: ['Начисления Ozon'],
  yandex: ['Заказы ЯМ', 'Взаиморасчёты ЯМ', 'Стоимость услуг ЯМ'],
}

function firstSource(shop: PulseShop): string {
  const forms = (shop as PulseShop & { forms?: Record<string, string[]> }).forms
  for (const period of shop.periods) {
    const names = forms?.[period]
    const missing = sources[shop.market]?.find(name => !Array.isArray(names) || !names.includes(name))
    if (missing) return `Проверьте наличие формы «${missing}» за ${period} и загрузите её, если она отсутствует.`
  }
  return 'Сверьте продажи, возвраты и расходы по SKU за оба периода с детализацией магазина.'
}

const fields = ['sales', 'refunds', 'qty', 'fee', 'delivery', 'ads', 'other'] as const

function issue(entry: Entry): string | null {
  const { shop, row, points } = entry
  const { item, cost } = row
  if (typeof cost !== 'bigint' || cost < 0n) return 'Укажите себестоимость единицы по закупочному документу.'
  if (row.ready !== true || typeof row.before !== 'bigint' || typeof row.after !== 'bigint') {
    return 'Сверьте количество выкупов и расходы за оба периода, затем пересчитайте вклад.'
  }
  if (item.pair?.length !== 2 || typeof item.net !== 'boolean') return 'Восстановите обе строки отчёта по товару.'
  for (const i of [0, 1] as const) {
    const p = item.pair[i]
    if (!p || !fields.every(k => Number.isSafeInteger(p[k])) ||
        !Number.isSafeInteger(p.current) || !Number.isSafeInteger(p.previous) ||
        p.previous < 0 || p.current < 0 || p.current > p.qty || p.refunds > 0 || (item.net && p.fee !== 0)) {
      return 'Проверьте количество, знак возвратов и включение комиссии в выручку.'
    }
    const saved = points.filter(point => point.period === shop.periods[i])
    const point = saved[0]
    if (saved.length > 1 || (point && (fields.some(k => point[k] !== p[k]) ||
        point.contribution !== (i ? row.after : row.before) || (i && point.cost !== null && point.cost !== cost)))) {
      return 'Сверьте сохранённую строку с текущим отчётом за ' + shop.periods[i] + '.'
    }
  }
  const p = item.pair[1]
  if (!p.previous) {
    const calculated = BigInt(p.sales) + BigInt(p.refunds) - BigInt(p.fee) - BigInt(p.delivery) -
      BigInt(p.ads) - BigInt(p.other) - BigInt(p.qty - p.current) * cost
    if (calculated !== row.after) return 'Сверьте вклад с выручкой, удержаниями и себестоимостью выкупленных единиц.'
  }
  return null
}

function evidence(shop: PulseShop, entries: Entry[]): Insight {
  const base = { group: 'Разбор', store: shop.id }
  const hold = (detail: string, action: string, sku?: string): Insight => ({
    ...base, sku, title: 'Вклад не подтверждён', detail, action, status: 'hold', amount: null,
  })
  let days
  try {
    days = normalize(shop.periods, [])
  } catch {
    return hold('Не удалось сопоставить даты отчётов.',
      'Выберите два непересекающихся периода одинаковой длины или два полных месяца по порядку.')
  }
  if (shop.partial) {
    const row = shop.partial.rows[0]
    return hold('Частичная детализация за ' + shop.partial.period + '.',
      row?.missing.find(s => s.trim()) || firstSource(shop), row?.sku)
  }
  const basis = shop.profitBasis
  if (!basis?.length) {
    const source = shop.lines.find(l => l.ref?.trim() && l.title?.trim() &&
      [l.before, l.after].every(n => Number.isSafeInteger(n) && n >= 0) &&
      shop.lines.filter(other => other.key === l.key).length === 1)
    if (!source) return hold(shop.sourceNotes?.missing || 'Нет проверенных строк по товарам.', firstSource(shop))
    return { ...base, title: 'Только строки отчёта', status: 'check', amount: null,
      detail: `${source.title}: ${source.ref}. Отдельная сумма не подтверждает вклад магазина.`,
      action: firstSource(shop) }
  }
  const rows = new Map(entries.map(e => [e.row.item, e]))
  if (entries.some(e => e.shop !== shop) || rows.size !== entries.length) {
    return hold('Повтор расчёта или другая версия магазина.', 'Оставьте одну текущую версию отчёта и пересчитайте SKU.')
  }
  const seen = new Set<string>()
  let total = 0n
  for (const item of basis) {
    const { sku } = item
    if (!sku?.trim() || !item.unit?.trim() || seen.has(sku.trim())) {
      return hold('Неоднозначная строка товара.', 'Сверьте повторяющиеся SKU и единицы измерения.', sku)
    }
    seen.add(sku.trim())
    if (item.direct) return hold('Есть только прямые начисления.',
      'Сверьте реализацию, возвраты и полный состав расходов по SKU.', sku)
    const entry = rows.get(item)
    if (!entry) return hold('Нет проверенного расчёта для текущей строки SKU.',
      'Сверьте закупочную цену и расходы по этому SKU в текущем отчёте.', sku)
    const action = issue(entry)
    if (action) return hold('Расчёт по товару не прошёл сверку.', action, sku)
    total += entry.row.after
  }
  if (rows.size !== basis.length) return hold('Есть строки вне товарного отчёта.', 'Обновите привязку SKU к магазину.')
  for (const line of shop.lines) {
    if (line.key !== 'delivery' && line.key !== 'ads:net') continue
    const field = line.key === 'delivery' ? 'delivery' : 'ads'
    if (line.basis?.[0] === 'matched' &&
        (line.basis[1] !== days.beforeDays || line.basis[1] !== days.afterDays)) continue
    if (!line.ref?.trim() || shop.lines.filter(l => l.key === line.key).length !== 1 ||
        [0, 1].some(i => !Number.isSafeInteger(i ? line.after : line.before) ||
          basis.reduce((sum, item) => sum + BigInt(item.pair[i][field]), 0n) !== BigInt(i ? line.after : line.before))) {
      return hold('Не сходится контрольная строка: ' + line.title + '.',
        'Сверьте итог по SKU, сторно и состав операций: ' + (line.ref || 'нужна ссылка на строку отчёта') + '.')
    }
  }
  return { ...base, sku: basis.length === 1 ? basis[0].sku : undefined,
    title: 'Вклад по проверенным строкам', status: 'fact', amount: total,
    detail: `${shop.periods[1]}: ${rub(total)}, SKU: ${basis.length}. Это не чистая прибыль.`,
    action: 'Для чистой прибыли отдельно подтвердите постоянные расходы и налог за этот период.' }
}

export function trust316(ctx: Context): Insight[] {
  const ids = new Set<string>()
  const mixed = new Set(ctx.shops.map(s => JSON.stringify(s.periods))).size > 1
  const result: Insight[] = []
  for (const shop of ctx.shops) {
    if (ids.has(shop.id)) continue
    ids.add(shop.id)
    const base = { group: 'Разбор', store: shop.id, amount: null }
    if (!shop.id?.trim() || ctx.shops.filter(s => s.id === shop.id).length !== 1) {
      result.push({ ...base, title: 'Магазин не определён', status: 'hold',
        detail: 'Пустой или повторный идентификатор магазина.', action: 'Проверьте кабинет и оставьте один отчёт магазина.' })
      continue
    }
    result.push(evidence(shop, ctx.entries.filter(e => e.shop.id === shop.id)))
    if (mixed) result.push({ ...base, title: 'Магазины рассчитаны отдельно', status: 'hold',
      detail: `${shop.label}: ${shop.periods.join(' → ')}. Даты магазинов различаются, общего итога нет.`,
      action: 'Для общего решения выберите одни и те же два периода во всех магазинах.' })
  }
  return result
}
