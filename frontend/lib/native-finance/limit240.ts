import type { Model } from './types240'

export function limit(m: Model): { threshold: number | null; lost: number | null } {
  const unavailable = { threshold: null, lost: null }
  if (!m || !['price', 'ads', 'freight'].includes(m.kind) ||
      !Number.isSafeInteger(m.qty) || m.qty < 1 ||
      typeof m.after !== 'bigint' || typeof m.variable !== 'bigint' || m.variable <= 0n ||
      typeof m.fixed !== 'bigint' || m.fixed < 0n ||
      typeof m.target !== 'bigint' || m.target < 0n) return unavailable

  const required = m.after + m.fixed
  if (required > m.variable) return unavailable
  // Сравниваем без округления вклада на единицу: variable × n ≥ required × qty.
  const threshold = required <= 0n ? 1 :
    Number((required * BigInt(m.qty) + m.variable - 1n) / m.variable)
  return { threshold, lost: m.qty - threshold }
}
