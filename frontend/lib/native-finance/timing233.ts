import { capital } from './capital233'
import type { Rate } from './types228'

function check(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Для расчёта срока закупки нужны неотрицательные безопасные целые числа.')
  }
}

export function timing(
  current: Rate['price'], next: Rate['price'], qty: number, days: number,
  slack: number, bps: number, daily: number,
): { holding: number; benefit: number; canWait: boolean } {
  for (const value of [current, next, qty, days, slack, bps, daily]) check(value)
  const goods = current * qty
  check(goods)
  check(next * qty)
  const { total: holding } = capital(goods, qty, days, bps, daily)
  check(holding)
  const benefit = (next - current) * qty - holding
  if (!Number.isSafeInteger(benefit)) {
    throw new Error('Выгода выходит за пределы точного расчёта в копейках.')
  }
  return { holding, benefit, canWait: days <= slack }
}
