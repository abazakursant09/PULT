import { roundDriverDivision } from './money'
import type { Row236 } from './types236'
import type { Choice } from './types239'
import type { Model } from './types240'

export function model(row: Row236, c: Choice): Model | null {
  const { item, cost, after } = row
  const { kind, gain } = c
  if (!row.ready || item.net !== false || item.direct || item.pair?.length !== 2 ||
      typeof cost !== 'bigint' || cost < 0n || typeof after !== 'bigint' ||
      typeof gain !== 'bigint' || gain <= 0n) return null

  for (const p of item.pair) {
    if (!p || p.refunds !== 0 || p.previous !== 0 || p.current !== 0 ||
        !Number.isSafeInteger(p.qty) || p.qty <= 0 ||
        !Number.isSafeInteger(p.sales) || p.sales <= 0) return null
  }
  const current = item.pair[1]
  if (![current.fee, current.delivery, current.ads, current.other]
    .every(n => Number.isSafeInteger(n) && n >= 0)) return null

  const qty = BigInt(current.qty)
  let sales = BigInt(current.sales)
  let fee = BigInt(current.fee)
  let delivery = BigInt(current.delivery)
  let ads = BigInt(current.ads)
  const other = BigInt(current.other)
  if (sales - fee - cost * qty - delivery - ads - other !== after) return null

  let target: bigint
  if (kind === 'price') {
    if (typeof c.target !== 'bigint' || c.target <= 0n) return null
    target = c.target
    const newSales = target * qty
    fee = roundDriverDivision(newSales * fee, sales)
    sales = newSales
  } else if (kind === 'ads') {
    // The choice's cap is not the modeled spend at the prior rate.
    ads -= gain
    target = ads
  } else if (kind === 'freight') {
    delivery -= gain
    target = delivery
  } else return null

  const variable = sales - fee - cost * qty - delivery
  const fixed = ads + other
  if (target < 0n || variable - fixed !== after + gain) return null
  return { kind, qty: current.qty, after, variable, fixed, target }
}
