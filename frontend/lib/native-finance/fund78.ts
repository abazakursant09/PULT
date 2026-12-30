import { needs78 } from './demand78'
import { limit78 } from './guard78'
import { timing78 } from './date78'
import { formatDriverMoney as rub } from './money'
import type { Item78, Pick78 } from './plan78'
import type { Insight } from './types250'

type State = { spent: bigint; gain: bigint; prev?: State; index: number; qty: number }
const compare = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0
const unique = (refs: string[]) => [...new Set(refs.map(s => s.trim()).filter(Boolean))]

// A cheaper eligible unit of the same SKU dominates a more expensive one.
function candidates(items: Item78[]): Pick78[] {
  const options: Pick78[] = []
  for (const item of items) {
    let left = Math.min(needs78(item, 30), limit78(item))
    if (!valid(left) || !left) continue
    const offers = [...item.offers].sort((a, b) => a.cost - b.cost || a.supplier.localeCompare(b.supplier))
    for (const offer of offers) {
      if (!left) break
      const profit = item.net - offer.cost
      if (!valid(offer.cost) || !valid(offer.capacity) || !offer.capacity ||
          !valid(profit) || profit <= 0 || profit < item.target) continue
      const { order, arrival, late } = timing78(item, offer)
      if (late !== 0) continue
      const qty = Math.min(left, offer.capacity)
      options.push({ sku: item.sku, supplier: offer.supplier, cost: offer.cost, profit, qty,
        order, arrival, refs: unique([...item.refs, ...offer.refs]) })
      left -= qty
    }
  }
  return options.sort((a, b) =>
    compare(BigInt(b.profit) * BigInt(a.cost), BigInt(a.profit) * BigInt(b.cost)) ||
    b.profit - a.profit || a.sku.localeCompare(b.sku))
}

// Binary lots represent every integer quantity. Keep only non-dominated states.
function optimize(options: Pick78[], budget: bigint): number[] {
  if (options.reduce((sum, o) => sum + BigInt(o.cost) * BigInt(o.qty), 0n) <= budget)
    return options.map(o => o.qty)
  let states: State[] = [{ spent: 0n, gain: 0n, index: -1, qty: 0 }]
  let work = 0
  for (const [index, option] of options.entries()) {
    let remaining = option.qty
    for (let size = 1; remaining; size *= 2) {
      const qty = Math.min(size, remaining)
      remaining -= qty
      const cost = BigInt(option.cost) * BigInt(qty)
      if (cost > budget) continue
      work += states.length
      if (work > 150000 || states.length > 10000) {
        // Bounded fallback: take whole units in descending profit/spend order.
        let cash = budget
        return options.map(o => {
          const n = o.cost ? Math.min(o.qty, Number(cash / BigInt(o.cost))) : o.qty
          cash -= BigInt(n) * BigInt(o.cost)
          return n
        })
      }
      const gain = BigInt(option.profit) * BigInt(qty)
      const next = states.slice()
      for (const prev of states) if (prev.spent + cost <= budget)
        next.push({ prev, index, qty, spent: prev.spent + cost, gain: prev.gain + gain })
      next.sort((a, b) => compare(a.spent, b.spent) || compare(b.gain, a.gain))
      states = []
      for (const s of next) if (!states.length || s.gain > states[states.length - 1].gain) states.push(s)
    }
  }
  const counts = options.map(() => 0)
  let s = states[states.length - 1]
  while (s.prev) {
    counts[s.index] += s.qty
    s = s.prev
  }
  return counts
}

export function allocate78(items: Item78[], budget: number): Pick78[] {
  if (!valid(budget)) return []
  const options = candidates(items)
  const counts = optimize(options, BigInt(budget))
  const result: Pick78[] = []
  options.forEach((o, i) => {
    const qty = counts[i]
    if (!qty) return
    const profit = o.profit * qty
    if (!valid(profit)) throw new RangeError('Прибыль строки выходит за предел точного расчёта')
    result.push({ ...o, qty, cost: o.cost * qty, profit })
  })
  return result
}

export function fund78(items: Item78[], budget: number, picks: Pick78[], store: string): Insight[] {
  if (!items.length && !picks.length) return []
  const scope = { store, group: 'Разбор' }
  const source = (refs: string[]) => refs.length ? ' Источник: ' + refs.join('; ') : ''
  const refs = unique((picks.length ? picks : items).flatMap(r => r.refs))
  const spent = picks.reduce((sum, p) => sum + BigInt(p.cost), 0n)
  if (!valid(budget) || spent > BigInt(budget) || !picks.length)
    return [{ ...scope, title: 'Закупка не распределена', amount: null, status: 'hold',
      detail: (!valid(budget) || spent > BigInt(budget) ? 'Проверьте общий лимит.' :
        'Нет подходящих партий в пределах бюджета.') + source(refs),
      action: 'Сверьте потребность на 30 дней, лимит запаса, сроки поставки и прибыль на штуку.' }]
  const gain = picks.reduce((sum, p) => sum + BigInt(p.profit), 0n)
  return [{ ...scope, status: 'model', title: 'Единый бюджет закупки', amount: gain,
    detail: 'Из ' + rub(BigInt(budget)) + ' распределено ' + rub(spent) + ', остаток ' +
      rub(BigInt(budget) - spent) + '. При продаже всех единиц прибыль ' + rub(gain) + '.' + source(refs),
    action: 'Не прибавляйте строки к итогу. Для больших наборов подбор может быть приближённым.' },
    ...picks.map((p): Insight => ({ ...scope, sku: p.sku, status: 'model', amount: BigInt(p.profit),
      title: p.supplier + ' · заказать ' + p.qty + ' шт.',
      detail: 'Закупка: ' + rub(BigInt(p.cost)) + '. Прибыль при продаже всей партии: ' +
        rub(BigInt(p.profit)) + '.' + source(unique(p.refs)),
      action: 'Подтвердите заказ на ' + p.order + ' и поступление к ' + p.arrival + '.' }))]
}
