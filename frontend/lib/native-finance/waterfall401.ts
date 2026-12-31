import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight } from './types250'

const fields = ['qty', 'sales', 'refunds', 'fee', 'delivery', 'ads', 'other'] as const
const expenses = ['fee', 'delivery', 'ads', 'other'] as const
const key = ({ shop, row }: Entry) => JSON.stringify([shop.market, shop.id, row.item.sku])

function explain({ shop, row, points }: Entry, duplicate: boolean): Insight {
  const { item, before, after } = row
  const scope = { group: 'Разбор', store: shop.id, sku: item.sku }
  const hold = (detail: string, action: string): Insight => ({
    ...scope, status: 'hold', title: 'Причина падения не сверена', amount: null, detail, action,
  })
  if (duplicate || !shop.id.trim() || !item.sku.trim() || !item.unit.trim() || !row.ready ||
      item.direct || typeof item.net !== 'boolean' || item.pair?.length !== 2 ||
      shop.partial?.rows.some(r => r.sku === item.sku) || (shop.profitBasis && !shop.profitBasis.includes(item))) {
    return hold('Нет однозначной полной пары строк по SKU.', 'Сверьте дубли, единицы товара и полноту отчётов.')
  }
  try {
    const periods = normalize(shop.periods, [])
    if (periods.beforeDays !== periods.afterDays) {
      return hold('Разная длительность периодов.', 'Выберите два полных периода равной длины.')
    }
  } catch {
    return hold('Периоды не сопоставлены.', 'Проверьте даты и пересечения отчётов.')
  }

  const goods: bigint[] = []
  const previous=item.pair[1].previous
  if(!Number.isSafeInteger(previous)||previous<0||previous>item.pair[0].qty-item.pair[0].previous||
     (previous>0&&(row.beforeCost==null||row.beforeCost<0n||points.find(p=>p.period===shop.periods[0])?.cost!==row.beforeCost))){
    return hold('Не подтверждены объём или стоимость исходной продажи.','Проверьте исходную продажу и себестоимость периода до возврата.')
  }
  const restored=BigInt(previous)*(row.beforeCost??0n)
  for (const i of [0, 1] as const) {
    const p = item.pair[i], period = shop.periods[i]
    const contribution = i === 0 ? before : after
    if (!fields.every(k => Number.isSafeInteger(p[k])) || p.qty < 0 || p.sales < 0 ||
        (i===0 && p.previous !== 0) || !Number.isSafeInteger(p.current) || p.current < 0 || p.current > p.qty ||
        p.refunds > 0 || (p.current + p.previous > 0) !== (p.refunds < 0) || p.sales + p.refunds < 0) {
      return hold(period + ': не разделены продажи, возвраты или корректировки.',
        'Сверьте суммы и количество возвратов с периодом исходных продаж.')
    }
    if (item.net && p.fee !== 0) {
      return hold(period + ': комиссия указана отдельно при нетто-выручке.',
        'Уточните, удержана ли комиссия в сумме продаж. Не вычитайте её повторно.')
    }
    const matches = points.filter(point => point.period === period)
    const saved = matches[0]
    if (matches.length > 1 || (saved && (saved.contribution !== contribution ||
        fields.some(k => saved[k] !== p[k]) ||
        (i === 1 && saved.cost !== null && saved.cost !== row.cost)))) {
      return hold(period + ': история не совпадает с отчётом.', 'Сверьте версию отчёта и расчёт по SKU.')
    }
    const qty = BigInt(p.qty - p.current)
    const cost = i === 0 ? saved?.cost : row.cost
    if (qty > 0n && (typeof cost !== 'bigint' || cost < 0n)) {
      return hold(period + ': нет подтверждённой себестоимости.', 'Укажите цену закупки именно для этого периода.')
    }
    const spent = qty === 0n ? 0n : qty * cost!
    const charges = expenses.reduce((sum, k) => sum + BigInt(p[k]), 0n)
    if (BigInt(p.sales) + BigInt(p.refunds) - charges - spent + (i===1?restored:0n) !== contribution) {
      return hold(period + ': сумма компонентов не совпадает с вкладом.',
        'Сверьте расходы и затраты на товары до копейки. Расхождение не отнесено на себестоимость.')
    }
    goods.push(spent)
  }

  const [a, b] = item.pair
  const delta = (k: typeof fields[number]) => BigInt(b[k]) - BigInt(a[k])
  const parts: [string, bigint, string][] = [
    [item.net ? 'Нетто-выручка с комиссией' : 'Выручка', delta('sales'), 'Сверьте цены после скидок и число продаж.'],
    [previous?'Возвраты с восстановлением закупочной стоимости':'Возвраты', delta('refunds')+restored, 'Сопоставьте возвраты с исходными заказами и суммами возврата.'],
    ['Логистика', -delta('delivery'), 'Сверьте объём отправлений, тарифы и габариты.'],
    ['Реклама', -delta('ads'), 'Сверьте начисления кампаний и количество выкупов.'],
    ['Прочие расходы', -delta('other'), 'Разберите удержания по актам и номерам операций.'],
    ['Затраты на товары', goods[0] - goods[1], 'Сверьте закупочные цены обоих периодов и количество единиц после возвратов.'],
  ]
  if (!item.net) parts.push(['Комиссия', -delta('fee'), 'Сверьте ставку комиссии и базу начисления.'])
  const worst = parts.reduce((low, [, v]) => v < low ? v : low, 0n)
  const leaders = parts.filter(([, v]) => v === worst)
  const offset = parts.reduce((sum, [, v]) => v > 0n ? sum + v : sum, 0n)
  const correction = expenses.some(k => a[k] < 0 || b[k] < 0)
  const title = leaders.length === 1 ? 'Главный фактор снижения' : 'Равные факторы снижения'
  return { ...scope, status: 'fact', title: title + ': ' + leaders.map(([name]) => name).join(', '),
    amount: worst,
    detail: `${shop.periods.join(' → ')}. Снижение ${rub(before - after)}, положительные сдвиги компенсировали ${rub(offset)}. ` +
      parts.map(([name, v]) => name + ': ' + rub(v, true)).join('; ') +
      (item.net ? '. Комиссия отдельно не выделена.' : '.') +
      (correction ? ' Отрицательные начисления учтены со знаком как корректировки.' : ''),
    action: leaders.map(([, , action]) => action).join(' ') + ' Это вклад статьи в изменение, не доказательство причины.' }
}

export function waterfall401(ctx: Context): Insight[] {
  const counts = new Map<string, number>()
  for (const entry of ctx.entries) counts.set(key(entry), (counts.get(key(entry)) ?? 0) + 1)
  const result: Insight[] = []
  for (const entry of ctx.entries) {
    const id = key(entry)
    if (!counts.has(id) || entry.row.after >= entry.row.before) continue
    result.push(explain(entry, counts.get(id) !== 1))
    counts.delete(id)
  }
  return result
}
