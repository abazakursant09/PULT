import type { Input } from './types228'

export function cash(
  free: number, reserve: number, bills: number, receipts: number,
  billDay: number, receiptDay: number,
): { limit: number; gap: number; day: number } {
  if (![free, reserve, bills, receipts].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Укажите суммы целыми неотрицательными числами в копейках.')
  }
  if (![billDay, receiptDay].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Дни платежа и поступления должны быть целыми неотрицательными числами.')
  }

  // Only a bill can lower the opening balance. Same-day receipts arrive after it.
  const drawdown = Math.max(0, bills - (receiptDay < billDay ? receipts : 0))
  const headroom = free - reserve - drawdown
  if (!Number.isSafeInteger(headroom)) {
    throw new Error('Дефицит превышает предел точного расчёта в копейках.')
  }
  const limit: Input['budget'] = Math.max(0, headroom)
  return { limit, gap: Math.max(0, -headroom), day: drawdown > 0 ? billDay : 0 }
}
