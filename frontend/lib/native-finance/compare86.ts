import { audit86 } from './audit86'
import { flow86 } from './flow86'
import type { Cycle86, Policy86, Result86, Shock86 } from './types86'

const policies: Policy86[] = ['roi', 'speed', 'gain']

function winner(plans: Result86[]): Result86 {
  return plans.reduce((best, next) =>
    next.gain > best.gain || (next.gain === best.gain && next.spent < best.spent) ? next : best)
}

export function compare86(lots: Cycle86[], cash: bigint, horizon: number, shock: Shock86, allowIdle=false):
  { best: Result86; single: Result86; plans: Result86[] } | null {
  const plans: Result86[] = []
  const singles: Result86[] = []
  for (const repeat of [true, false]) {
    for (const policy of policies) {
      const result = flow86(lots, cash, horizon, shock, policy, repeat)
      if (!result) continue
      if (!audit86(lots, cash, horizon, shock, result)) return null
      if (result.trades.length||allowIdle) (repeat ? plans : singles).push(result)
    }
  }
  if (!plans.length || !singles.length) return null
  return { best: winner(plans), single: winner(singles), plans }
}
