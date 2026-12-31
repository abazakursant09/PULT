import { limit } from './limit240'
import { roundDriverDivision } from './money'
import type { Model, Scenario } from './types240'

export function scenarios(m: Model): Scenario | null {
  if (!m || !Number.isSafeInteger(m.qty) || m.qty < 1 ||
      !['price', 'ads', 'freight'].includes(m.kind) ||
      typeof m.variable !== 'bigint' || typeof m.after !== 'bigint' ||
      typeof m.fixed !== 'bigint' || m.fixed < 0n ||
      typeof m.target !== 'bigint' || m.target < 0n) return null

  const qty = BigInt(m.qty)
  // Округляем вклад всего объёма, а не одной единицы.
  const change = (units: bigint) =>
    roundDriverDivision(m.variable * units, qty) - m.fixed - m.after

  return {
    model: m,
    low: change(qty - 1n),
    base: change(qty),
    high: change(qty + 1n),
    ...limit(m),
  }
}
