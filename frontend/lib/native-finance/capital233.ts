import type { Line, Plan } from './types228'

export function capital(
  cost: Plan['cost'], qty: Line['qty'], days: number, bps: number, daily: number,
): { interest: number; storage: number; total: number } {
  for (const value of [cost, qty, days, bps, daily]) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error('Все параметры должны быть неотрицательными целыми числами в безопасном диапазоне.')
    }
  }

  const duration = BigInt(days)
  const denominator = 10_000n * 365n
  const interest = (BigInt(cost) * BigInt(bps) * duration + denominator / 2n) / denominator
  const storage = BigInt(qty) * duration * BigInt(daily)
  const total = interest + storage
  if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Сумма процентов и хранения превышает предел точного расчёта в копейках.')
  }
  return { interest: Number(interest), storage: Number(storage), total: Number(total) }
}
