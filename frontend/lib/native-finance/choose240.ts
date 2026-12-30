import type { Mode, Scenario } from './types240'

const priority: Mode[] = ['freight', 'ads', 'price']

function same(a: Scenario, b: Scenario): boolean {
  const x = a.model, y = b.model
  return x.qty === y.qty && x.after === y.after && x.variable === y.variable &&
    x.fixed === y.fixed && x.target === y.target && a.low === b.low && a.base === b.base &&
    a.high === b.high && a.threshold === b.threshold && a.lost === b.lost
}

function eligible(s: Scenario): boolean {
  const { qty } = s.model
  return Number.isSafeInteger(qty) && qty > 0 &&
    [s.threshold, s.lost].every(n => n !== null && Number.isSafeInteger(n) && n >= 0 && n <= qty) &&
    s.low >= 0n && s.base > 0n && s.low <= s.base && s.base <= s.high
}

export function choose(list: Scenario[]): Scenario | null {
  const unique = new Map<Mode, Scenario | null>()
  for (const scenario of list) {
    const kind = scenario.model.kind
    const prior = unique.get(kind)
    if (prior === undefined) unique.set(kind, scenario)
    else if (prior !== null && !same(prior, scenario)) unique.set(kind, null)
  }

  let best: Scenario | null = null
  for (const kind of priority) {
    const candidate = unique.get(kind)
    if (!candidate || !eligible(candidate)) continue
    if (!best || candidate.low > best.low ||
        (candidate.low === best.low && candidate.base > best.base)) {
      best = candidate
    }
  }
  return best
}
