import { solve } from './solve228'
import type { Input, Line, Option, Plan } from './types228'

type Spread = { plan: Plan; shares: { name: string; percent: number }[]; peak: number }
type Ratio = { max: bigint; total: bigint }

function lower(a: Ratio, b: Ratio): boolean {
  return a.max * b.total < b.max * a.total
}

function concentration(plan: Plan): Ratio {
  let total = BigInt(0), max = BigInt(0)
  for (const order of plan.orders) {
    if (!Number.isSafeInteger(order.goods) || order.goods < 0) throw new Error('Проверьте сумму товаров.')
    const goods = BigInt(order.goods)
    total += goods
    if (goods > max) max = goods
  }
  return { total, max }
}

export function spread(groups: Option[][], input: Input, plan: Plan): Spread | null {
  const original = concentration(plan)
  if (!original.total) return null
  let work = 500_000
  function tick(n = 1) {
    work -= n
    if (work < 0) throw new Error('Слишком много вариантов распределения. Сократите выбор поставщиков.')
  }

  // The plan keeps whole lots. Surplus usable units do not increase demand coverage.
  const limits = new Map(input.needs.map(need => [need.product, need.qty]))
  const target = new Map<string, number>()
  for (const order of plan.orders) {
    for (const line of order.lines) {
      const product = line.product
      target.set(product, Math.min(limits.get(product) ?? Infinity, (target.get(product) ?? 0) + line.good))
    }
  }

  const choices = groups.filter(group => group.length > 0)
  let combinations = 1
  for (const group of choices) {
    combinations *= group.length + 1
    if (combinations > 100_000) throw new Error('Слишком много сочетаний для точного сравнения поставщиков.')
  }
  let best: Plan | null = null
  let bestRatio = original
  // Mixed radix: each group offers its alternatives and one skip.
  for (let index = 1; index < combinations; index++) {
    tick(choices.length)
    let code = index, value = 0, required = 0, covered = 0
    const lines: Line[] = []
    const coverage = new Map<string, number>()
    for (const group of choices) {
      const digit = code % (group.length + 1)
      code = Math.floor(code / (group.length + 1))
      if (!digit) continue
      const option = group[digit - 1]
      value += option.value
      required += option.required
      covered += option.covered
      for (const line of option.lines) {
        tick()
        lines.push(line)
        coverage.set(line.product, (coverage.get(line.product) ?? 0) + line.good)
      }
    }
    tick(target.size)
    let enough = true
    for (const [product, qty] of target) {
      if ((coverage.get(product) ?? 0) < qty) enough = false
    }
    if (!enough || !lines.length) continue

    // One indivisible option prevents solve from silently dropping selected products.
    // Shift both sides equally so a feasible zero-gain order beats the empty plan.
    const shift = required === 0 && value < Number.MAX_SAFE_INTEGER ? 1 : 0
    const candidate = solve([[{ lines, covered, value: value + shift, required: required + shift }]], input)
    if (!candidate.orders.length) continue
    candidate.gain -= shift
    const ratio = concentration(candidate)
    if (!lower(ratio, original)) continue
    if (!best || candidate.gain > best.gain || (candidate.gain === best.gain && lower(ratio, bestRatio))) {
      best = candidate
      bestRatio = ratio
    }
  }
  if (!best) return null
  const percent = (goods: bigint) =>
    Number((goods * BigInt(1000) + bestRatio.total / BigInt(2)) / bestRatio.total) / 10
  const shares = best.orders.map(order => ({ name: order.name, percent: percent(BigInt(order.goods)) }))
  return { plan: best, shares, peak: percent(bestRatio.max) }
}
