import type { Risk236 } from './types236'

type Scenario = { label: string; impact: number; rate: number | null }

function halfUp(numerator: bigint, denominator: bigint): number {
  const rounded = (numerator + denominator / 2n) / denominator
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('Результат сценария превышает предел точного расчёта.')
  }
  return Number(rounded)
}

export function repeat(risks: Risk236[]): Scenario[] {
  const scenarios: Scenario[] = []
  for (const { label, before, after, loss } of risks) {
    if (![before, after, loss].every(Number.isSafeInteger)) {
      throw new Error('Значения показателя и потери должны быть целыми числами в безопасном диапазоне.')
    }
    if (after < 0 || loss <= 0) continue
    if (before <= 0) {
      scenarios.push({ label, impact: loss, rate: null })
      continue
    }
    const base = BigInt(before)
    const change = BigInt(loss)
    // Round the display percentage and the projected loss independently.
    const rate = halfUp(change * 10_000n, base) / 100
    const impact = halfUp(change * BigInt(after), base)
    scenarios.push({ label, impact, rate })
  }
  return scenarios
}
