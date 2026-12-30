import { classify, optimize } from './assortment'
import type { Entry as StockEntry } from './assortment'
import { coverage } from './coverage237'
import { formatDriverMoney as money, roundDriverDivision as round } from './money'
import { verdict } from './verdict237'
import type { PulseShop } from './types'
import type { Context, Entry, Insight } from './types250'

// Only explicit mappings, never a match by display name or coincident local SKU.
type Link = {
  confirmed: boolean; market: string; store: string; sku: string; unit: string; product: string
}
type Center = Link[] | { links?: Link[] }

function linked(shop: PulseShop, entry: Entry): string | null {
  const center = (shop as PulseShop & { center227?: Center }).center227
  const links = Array.isArray(center) ? center : center?.links
  if (!Array.isArray(links)) return null
  const { sku, unit } = entry.row.item
  const products = new Set<string>()
  for (const link of links) {
    if (link?.confirmed !== true || link.market !== shop.market || link.store !== shop.id ||
        link.sku !== sku || link.unit !== unit) continue
    if (typeof link.product !== 'string' || !link.product.trim() || link.product.trim() !== link.product) return null
    products.add(link.product)
  }
  return products.size === 1 ? [...products][0] : null
}

function hold(title: string, detail: string, action: string): Insight {
  return { title, detail, action, status: 'hold', amount: null }
}

function stockRow(entry: Entry): StockEntry | null {
  const { shop, row } = entry
  const { sku, unit, assortment: data } = row.item
  if (!data || row.cost === null || row.cost <= 0n || !data.supplierSku?.trim() ||
      data.supplierSku !== data.supplierSku.trim() ||
      !/^\d{4}-\d\d-\d\d$/.test(data.asOf) || !Number.isFinite(Date.parse(data.asOf)) ||
      new Date(data.asOf).toISOString().slice(0, 10) !== data.asOf ||
      ![data.stock, data.reserved, data.incoming, data.demand, data.limit, data.fixed, data.pack,
        data.minimum, data.revenue].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !data.pack || !data.minimum || data.reserved > data.stock ||
      !Number.isSafeInteger(data.netUnit) || !Array.isArray(data.series)) return null
  return { id: JSON.stringify([shop.id, sku]), shop: shop.id, market: shop.market,
    sku, unit, data, cost: row.cost, before: row.before, after: row.after }
}

export function strategy249(ctx: Context): Insight[] {
  const { shops, entries, snapshot, goal } = ctx
  const owners = new Map(shops.map(s => [s.id, s]))
  if (owners.size !== shops.length || shops.some(s => !s.id.trim() || s.id !== s.id.trim() || !s.market.trim()) ||
      entries.some(({ shop }) => {
        const owner = owners.get(shop.id)
        return !owner || owner.market !== shop.market || owner.costScope !== shop.costScope ||
          owner.periods[0] !== shop.periods[0] || owner.periods[1] !== shop.periods[1]
      })) {
    return [hold('Сводный вклад не рассчитан', 'Повтор магазина или несовпадение источников.',
      'Оставьте по одному отчёту каждого магазина и обновите строки за выбранные периоды.')]
  }
  const values = Object.fromEntries(shops.map(shop => [shop.id,
    entries.filter(e => e.shop.id === shop.id && e.shop.market === shop.market).map(e => e.row)]))
  const check = verdict(shops, values, null, false)
  const gap = shops.flatMap(shop => coverage(shop, values[shop.id]))[0]
  if (gap || check.amount === null || entries.length !== shops.reduce((n, s) => n + values[s.id].length, 0)) {
    return [hold('Сводный вклад не рассчитан', gap || check.detail,
      'Сверьте состав SKU и загрузите одинаковые периоды для всех магазинов.')]
  }
  const period = shops[0].periods[1]
  const total = BigInt(check.amount)
  const result: Insight[] = [{
    title: 'Вклад всех магазинов', status: 'fact', amount: total,
    detail: `${period}: ${money(total)} по ${shops.length} магаз. До постоянных расходов и налога.`,
    action: 'Сверьте вклад магазинов с отчётом о чистой прибыли.',
  }]

  const groups = new Map<string, { product: string; members: Entry[] }>()
  const pools = new Map<string, Set<string>>()
  for (const entry of entries) {
    const product = linked(owners.get(entry.shop.id)!, entry)
    if (!product) continue
    const key = JSON.stringify([product, entry.row.item.unit])
    const article = entry.row.item.assortment?.supplierSku
    if (article) {
      const products = pools.get(article) ?? new Set<string>()
      products.add(key)
      pools.set(article, products)
    }
    const group = groups.get(key) ?? { product, members: [] }
    group.members.push(entry)
    groups.set(key, group)
  }
  const stock: StockEntry[] = []
  let matched = 0
  for (const { product, members: group } of groups.values()) {
    if (new Set(group.map(e => e.shop.market)).size < 2 ||
        new Set(group.map(e => e.shop.id)).size !== group.length) continue
    const amount = group.reduce((sum, e) => sum + e.row.after, 0n)
    const parts = group.map(e => e.shop.label + ' · ' + e.row.item.sku + ': ' + money(e.row.after))
    result.push({ title: 'Один товар: ' + product, status: 'fact', amount,
      detail: parts.join('; ') + '. Это часть сводного вклада, не дополнительный доход.',
      action: 'Сравните комиссии и доставку на единицу по этим карточкам.' })
    matched += group.length
    const rows = group.map(stockRow)
    if (rows.some(r => !r || r.data.asOf < period.split('/')[1]) ||
        new Set(rows.map(r => r?.data.asOf)).size !== 1) {
      result.push(hold('Размещение: ' + product, 'Нет сопоставимых складских снимков.',
        'Укажите остаток, резерв, поставки в пути и спрос на одну дату не раньше конца периода.'))
      continue
    }
    const valid = rows as StockEntry[]
    // The optimizer shares capacity by supplierSku. Never split one product's
    // allowance across multiple aliases or merge unrelated products into it.
    const article = valid[0].data.supplierSku
    if (pools.get(article)?.size !== 1 || valid.some(r => r.data.supplierSku !== article ||
        r.data.limit !== valid[0].data.limit)) {
      result.push(hold('Размещение: ' + product, 'Не подтверждён единый лимит поставщика.',
        'Сверьте артикул поставщика, единицу и общий лимит для всех карточек товара.'))
      continue
    }
    stock.push(...valid)
    const positions = classify(valid)
    const source = positions.filter(r => r.excess > 0 && !r.hold).sort((a,b) => b.excess - a.excess)[0]
    const destination = positions.filter(r => r.market !== source?.market && r.gap > 0 && !r.hold)
      .sort((a,b) => b.gap - a.gap)[0]
    const move = source && destination ? Math.min(source.excess, destination.gap) : 0
    result.push({ title: 'Размещение: ' + product, status: 'check', amount: null,
      detail: valid[0].data.asOf + ': ' + positions.map(r =>
        `${owners.get(r.shop)!.label}: свободно ${r.data.stock - r.data.reserved}, в пути ${r.data.incoming}, дефицит ${r.gap}`
      ).join('; ') + '. Перевозка не оценена.',
      action: move ? `Проверьте перенос ${move} ${source.unit} из «${owners.get(source.shop)!.label}» в «${owners.get(destination.shop)!.label}»: уточните срок и тариф. После переноса пересчитайте закупку.`
        : 'Сверьте спрос и резерв до перемещения: подходящей пары для переноса нет.' })
  }
  if (matched < entries.length) result.push(hold('Связи товаров между площадками',
    `Без однозначной пары: ${entries.length - matched} из ${entries.length}. Совпадения SKU недостаточно.`,
    'Подтвердите в центре закупок один товар и единицу для каждой карточки на разных площадках.'))

  const current = snapshot?.period === period ? snapshot : null
  const safe = current?.safe
  if (safe == null || !Number.isSafeInteger(safe) || safe < 0 || current?.gap !== 0) {
    result.push(hold('Общий бюджет закупок', 'Свободные деньги после резерва не подтверждены.',
      'Сверьте календарь платежей, резерв и кассовый разрыв за текущий период.'))
  } else if (stock.length !== entries.length || new Set(stock.map(r => r.data.asOf)).size !== 1 ||
      stock.some(r => r.data.peer)) {
    result.push(hold('Общий бюджет закупок', `Лимит ${money(BigInt(safe))} не распределён.`,
      'Сверьте пересечение спроса, лимиты и снимки всех магазинов на одну дату не раньше конца периода.'))
  } else {
    const plan = optimize(classify(stock), BigInt(safe), 0n)
    if (!plan) result.push(hold('Общий бюджет закупок', 'Нет однозначного плана в пределах лимита.',
      'Сверьте единицы, размер упаковки и общий лимит по артикулу поставщика.'))
    else {
      const orders = stock.filter(r => plan.plan.has(r.id)).map(r =>
        `${owners.get(r.shop)!.label} · ${r.sku}: ${plan.plan.get(r.id)} ${r.unit}`)
      result.push({ title: 'Общий бюджет закупок', status: 'model', amount: plan.spend,
        detail: `Без перемещений: закупка ${money(plan.spend)} из ${money(BigInt(safe))}, останется ${money(plan.remaining)}. Это расход, не прибыль.`,
        action: orders.length ? 'Проверьте партии до заказа: ' + orders.join('; ') :
          'Не увеличивайте заказ без проверки минимальных партий и маржи.' })
    }
  }

  if (goal == null || current?.net == null || !Number.isSafeInteger(current.net) || current.missing.length) {
    result.push(hold('Цель по чистой прибыли', 'Вклад товаров не заменяет чистую прибыль.',
      goal == null ? 'Укажите цель по чистой прибыли.' : 'Подтвердите расходы и налог за ' + period + '.'))
  } else {
    const net = BigInt(current.net)
    result.push({ title: 'Отклонение от цели', status: 'fact', amount: net - goal,
      detail: `Чистая прибыль ${money(net)}, цель ${money(goal)}. Разница ${money(net - goal, true)}.`,
      action: net < goal ? 'Проверьте недобор по товарам и постоянным расходам.' : 'Сверьте денежный резерв перед расширением.' })
  }
  for (const sign of [1n, -1n]) {
    const delta = round(total * sign, 10n)
    result.push({ title: sign > 0n ? 'Рост объёма на 10%' : 'Снижение объёма на 10%',
      status: 'model', amount: delta,
      detail: `Вклад ${money(total + delta)}, изменение ${money(delta, true)} при прежней структуре и вкладе на единицу. Не прогноз чистой прибыли.`,
      action: sign > 0n ? 'Сверьте запас и доступный лимит закупки до роста продаж.' :
        'Пересчитайте партии и проверьте, хватит ли вклада на постоянные расходы.' })
  }
  return result
}
