import { capital } from './capital233'
import { solve } from './solve228'
import type { Input, Option, Plan } from './types228'

function count(n: number): number {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error('Нужны целые неотрицательные значения в пределах точности расчёта.')
  }
  return n
}

function percent(net: number, cost: number): number | null {
  if (!cost) return null
  const divisor = BigInt(cost)
  const hundredths = (BigInt(net) * BigInt(10000) + divisor / BigInt(2)) / divisor
  return count(Number(hundredths)) / 100
}

export function optimize(groups: Option[][], input: Input, days: number, bps: number, daily: number):
  { plan: Plan; net: number; roi: number | null } {
  const budget = count(input.budget)
  count(days)
  count(bps)
  count(daily)
  let work = 2_000_000
  function tick(size = 1) {
    work -= size
    if (work < 0) throw new Error('Слишком много вариантов для точного расчёта. Сократите выбор.')
  }

  const choices: Option[][] = []
  let combinations = 1
  for (const group of groups) {
    tick()
    if (!group.length) continue
    combinations *= group.length + 1
    if (combinations > 100_000) throw new Error('Слишком много сочетаний для точного расчёта.')
    for (const option of group) {
      tick(1 + option.lines.length)
      count(option.value)
      count(option.required)
      count(option.covered)
      if (!option.lines.length) throw new Error('Вариант закупки не содержит строк.')
      for (const line of option.lines) {
        count(line.qty)
        count(line.goods)
        count(line.packing)
      }
    }
    choices.push(group)
  }

  let plan: Plan = { orders: [], cost: 0, gain: 0 }
  let net = 0
  const lines: Option['lines'] = []

  function visit(index: number, value: number, required: number, covered: number, qty: number) {
    tick()
    if (index === choices.length) {
      if (!lines.length) return
      tick(lines.length)
      // One indivisible option: apply supplier thresholds across all selected products.
      const candidate = solve([[{ lines, value, required, covered }]], input)
      if (!candidate.orders.length) return
      const charges = capital(candidate.cost, qty, days, bps, daily)
      if (count(charges.storage) > budget - candidate.cost) return
      const gain = candidate.gain - count(charges.total)
      if (gain < required) return
      // For equal positive net, lower cost maximizes exact ROI before rounding.
      if (gain > net || (gain === net && candidate.cost < plan.cost)) {
        plan = candidate
        net = gain
      }
      return
    }
    for (const option of choices[index]) {
      const start = lines.length
      let units = qty
      for (const line of option.lines) {
        tick()
        lines.push(line)
        units = count(units + line.qty)
      }
      visit(index + 1, count(value + option.value), count(required + option.required),
        count(covered + option.covered), units)
      lines.length = start
    }
    visit(index + 1, value, required, covered, qty)
  }
  visit(0, 0, 0, 0, 0)
  return { plan, net, roi: percent(net, plan.cost) }
}
