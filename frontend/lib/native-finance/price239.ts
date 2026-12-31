import { formatDriverMoney, roundDriverDivision } from './money'
import type { Row236 } from './types236'
import type { Choice } from './types239'

export function price(row: Row236): Choice | null {
  const { item, ready, before, after, cost } = row
  if (!ready || item.net !== false || item.direct || item.pair?.length !== 2 ||
      typeof cost !== 'bigint' || cost < 0n || typeof before !== 'bigint' || typeof after !== 'bigint') return null
  for (const p of item.pair) {
    if (!p || p.refunds !== 0 || p.previous !== 0 || p.current !== 0 ||
        ![p.qty, p.sales, p.fee, p.delivery, p.ads, p.other].every(Number.isSafeInteger) ||
        p.qty <= 0 || p.sales <= 0 || p.fee < 0 || p.fee >= p.sales ||
        p.delivery < 0 || p.ads < 0 || p.other < 0) return null
  }

  const [old, now] = item.pair
  const priorQty = BigInt(old.qty), qty = BigInt(now.qty)
  if (after * priorQty >= before * qty) return null
  const sales = BigInt(now.sales), fee = BigInt(now.fee)
  const expenses = cost * qty + BigInt(now.delivery) + BigInt(now.ads) + BigInt(now.other)
  if (sales - fee - expenses !== after) return null

  // Keep the previous contribution per unit fractional until the final price.
  const goal = before > 0n ? before * qty : 0n
  const numerator = (expenses * priorQty + goal) * sales
  const denominator = qty * (sales - fee)
  let target = (numerator + priorQty * denominator - 1n) / (priorQty * denominator)

  // Rounding the total fee up at a half-kopeck can leave a fractional goal
  // uncovered. Net receipts must strictly exceed required - 0.5 before rounding.
  const required = expenses + (goal + priorQty - 1n) / priorQty
  const roundedFloor = ((2n * required - 1n) * sales) / (2n * denominator) + 1n
  if (roundedFloor > target) target = roundedFloor
  const revenue = target * qty
  const gain = revenue - roundDriverDivision(revenue * fee, sales) - expenses - after
  if (gain <= 0n) return null
  return {
    kind: 'price', target, gain,
    title: 'Проверить цену от ' + formatDriverMoney(target) + ' за единицу',
    detail: (before > 0n ? 'Чтобы восстановить прежний вклад на единицу' : 'Чтобы выйти в ноль') +
      ', проверьте цену при неизменном объёме продаж, расходах и доле комиссии. ' +
      'Расчётный прирост вклада — ' + formatDriverMoney(gain) + '. Это не прогноз спроса.',
  }
}
