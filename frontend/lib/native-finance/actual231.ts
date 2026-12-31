import type { Receipt } from './audit230'
import { funds } from './funds229'
import { settle } from './settle230'
import type { Fact } from './types231'

// Exact products even when the intermediate multiplication exceeds MAX_SAFE_INTEGER.
function allocate(amount: number, weights: number[]): number[] {
  if (!amount) return weights.map(() => 0)
  const total = weights.reduce((sum, weight) => sum + BigInt(weight), BigInt(0))
  if (!total) throw new Error('Нет стоимости для распределения суммы по строкам заказа.')
  const numerators = weights.map(weight => BigInt(amount) * BigInt(weight))
  const shares = numerators.map(n => Number(n / total))
  const extra = amount - shares.reduce((sum, share) => sum + share, 0)
  const ranked = numerators.map((n, i) => ({ i, remainder: n % total }))
  ranked.sort((a, b) => a.remainder === b.remainder ? a.i - b.i : a.remainder > b.remainder ? -1 : 1)
  for (let i = 0; i < extra; i++) shares[ranked[i].i]++
  return shares
}

export function actual(rows: Receipt[]): Fact[] {
  if (!Array.isArray(rows)) throw new Error('Проверьте журнал приёмки.')
  const facts: Fact[] = []
  for (const row of rows) {
    if (row?.closed === null) continue
    funds([row], 0)
    const { order, received, bad, date, closed, due } = row
    const recovery = row.recovery ?? { refund: 0, replaced: received.map(() => 0) }
    settle(row, recovery)
    const usable = received.map((qty, i) => qty - bad[i] + recovery.replaced[i])
    const freight = allocate(order.shipping, order.lines.map(line => line.goods))
    const refund = allocate(recovery.refund, order.lines.map((line, i) =>
      (line.qty - usable[i]) * line.price))
    const elapsed = (start: string) => (Date.parse(closed) - Date.parse(start)) / 86400000
    const days = elapsed(date)
    const late = due === null ? null : Math.max(0, elapsed(due))
    order.lines.forEach((line, i) => {
      const { supplier, article, product, unit, qty, price } = line
      const cost = line.goods + line.packing + freight[i] - refund[i]
      facts.push({ supplier, article, product, unit, date, qty, usable: usable[i], cost, price, days, late })
    })
  }
  return facts
}
