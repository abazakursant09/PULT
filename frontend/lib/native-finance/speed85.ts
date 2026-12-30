import { candidate85 } from './candidate85'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Insight } from './types250'
import type { Lot85 } from './types85'

function duration(lot: Lot85, old: Econ82, now: Econ82): string {
  const span = normalize([old.period, now.period], [])
  const a = BigInt(old.qty!), b = BigInt(now.qty!)
  const x = BigInt(span.beforeDays), y = BigInt(span.afterDays)
  const [units, days] = a * y <= b * x ? [a, x] : [b, y]
  const stock = BigInt(lot.stock), qty = BigInt(lot.max)
  function until(count: bigint, percent: bigint) {
    const rate = units * percent
    return (count * days * 100n + rate - 1n) / rate
  }
  // Both milestones start today: don't round the two selling stages separately.
  function timeline(percent: bigint) {
    return 'остаток уйдёт за ' + until(stock, percent) + ' дн., вся партия — за ' +
      until(stock + qty, percent) + ' дн. от начала продаж.'
  }
  return 'Продажи: ' + a + ' шт. за ' + x + ' дн. → ' + b + ' шт. за ' + y + ' дн. ' +
    'Сначала остаток ' + stock + ' шт., затем новая партия ' + qty + ' шт. на ' + rub(qty * lot.cost) +
    '. При меньшем дневном темпе: ' + timeline(100n) + ' При снижении спроса на 10%: ' + timeline(90n) +
    ' Без перерыва в наличии. Это срок продажи, не поступления денег.'
}

export function speed85(rows: Econ82[], store: string): Insight[] {
  const [current, previous] = [...new Set(rows.map(r => r.period))].sort().reverse()
  const groups = new Map<string, Econ82[]>()
  for (const row of rows) {
    if (row.period !== current && row.period !== previous) continue
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku, group)
  }
  const result: Insight[] = []
  for (const [sku, items] of groups) {
    const now = items.filter(r => r.period === current)
    if (!now.length) continue
    const old = items.filter(r => r.period === previous)
    const lot = now.length !== 1 || old.length > 1 ? 'Сверьте повторные строки SKU за период.'
      : candidate85(now[0], old[0])
    const refs = [...new Set([...old, ...now].flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const periods = (old.length ? previous + ' → ' : '') + current + ' · '
    const scope = { store, sku, group: 'Разбор', title: 'Срок продажи дополнительной партии', amount: null }
    if (typeof lot === 'string') {
      result.push({ ...scope, status: 'hold', detail: periods + 'Срок продажи не рассчитан.' + source, action: lot })
      continue
    }
    result.push({ ...scope, status: 'model', detail: periods + duration(lot, old[0], now[0]) + source,
      action: 'Дата поступления денег неизвестна. Нужны график выплат площадки и привязка выкупов к выплате.' })
  }
  return result
}
