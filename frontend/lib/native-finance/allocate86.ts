import { days86 } from './days86'
import { net86 } from './net86'
import type { Cycle86, Policy86, Shock86 } from './types86'

export function allocate86(lots: Cycle86[], cash: bigint, leftDays: number,
  firstSet: Set<string>, shock: Shock86, policy: Policy86): number[] {
  const result = lots.map(() => 0)
  if (cash <= 0n || !Number.isSafeInteger(leftDays) || leftDays <= 0) return result
  const ranked: { index: number; id: string; max: number; gain: bigint; divisor: bigint }[] = []
  for (const [index, lot] of lots.entries()) {
    if (lot.cost <= 0n || lot.cost > cash || !Number.isSafeInteger(lot.max) || lot.max <= 0) continue
    const gain = net86(lot, shock)
    if (gain === null || gain <= 0n) continue
    const first = firstSet.has(lot.id)
    let low = 0, high = Math.min(lot.max, Number(cash / lot.cost)), paid = 0
    while (low < high) {
      const n = low + Math.ceil((high - low) / 2)
      const time = days86(lot, n, first, shock)
      if (time && time.sale >= 0 && time.sale <= time.paid && time.paid > 0 &&
          Number.isSafeInteger(time.paid) && time.paid <= leftDays) {
        low = n
        paid = time.paid
      } else high = n - 1
    }
    if (!low) continue
    // Rank once using the largest feasible batch before other lots consume cash.
    const divisor = policy === 'gain' ? 1n : policy === 'roi' ? lot.cost : lot.cost * BigInt(paid)
    ranked.push({ index, id: lot.id, max: low, gain, divisor })
  }
  ranked.sort((a, b) => {
    const diff = a.gain * b.divisor - b.gain * a.divisor
    if (diff !== 0n) return diff > 0n ? -1 : 1
    return a.id < b.id ? -1 : a.id > b.id ? 1 : a.index - b.index
  })
  for (const { index, max } of ranked) {
    const cost = lots[index].cost
    const n = Math.min(max, Number(cash / cost))
    result[index] = n
    cash -= BigInt(n) * cost
    if (!cash) break
  }
  return result
}
