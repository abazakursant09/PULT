import { options } from './options228'
import { solve } from './solve228'
import type { Input, Option, Plan } from './types228'

type Backup = { name: string; alternative: Plan | null; missing: number }

function add(a: number, b: number): number {
  if (!Number.isSafeInteger(b) || b < 0 || !Number.isSafeInteger(a + b)) {
    throw new Error('Количество или сумма вне допустимого диапазона.')
  }
  return a + b
}

export function backup(input: Input, plan: Plan): Backup[] {
  const names = [...new Set(plan.orders.map(order => order.name))]
  if (!names.length) return []
  if (names.length > 20 || names.length * input.needs.length > 200) {
    throw new Error('Слишком много поставщиков или товаров для проверки замены.')
  }
  const index = new Map(input.needs.map((need, i) => [need.product, i]))
  const required = input.needs.map(() => 0)
  for (const order of plan.orders) {
    for (const line of order.lines) {
      const i = index.get(line.product)
      if (i === undefined || input.needs[i].unit !== line.unit || line.supplier !== order.name) {
        throw new Error('Строка плана не соответствует товару или поставщику.')
      }
      required[i] = Math.min(input.needs[i].qty, add(required[i], line.good))
    }
  }
  const total = required.reduce(add, 0)
  let work = 1_000_000
  function tick(n: number) {
    work -= n
    if (work < 0) throw new Error('Слишком много вариантов замены. Сократите выбор поставщиков или партий.')
  }

  return names.map(name => {
    const groups = input.needs.map(need => options({
      ...need, offers: need.offers.filter(offer => offer.supplier !== name),
    }, input))
    const best = solve(groups, input)
    const covered = required.map(() => 0)
    for (const order of best.orders) {
      for (const line of order.lines) {
        const i = index.get(line.product)!
        covered[i] = Math.min(required[i], add(covered[i], line.good))
      }
    }
    const missing = total - covered.reduce(add, 0)
    const result: Backup = { name, alternative: missing ? null : best, missing }
    if (!missing) return result

    // solve may skip a required item. Bundle each candidate so it can only
    // accept the entire basket, with freight and minima evaluated together.
    const basket: Option = { lines: [], covered: 0, value: 0, required: 0 }
    function visit(i: number, deficit: number, base: number): void {
      tick(1)
      if (deficit > result.missing || base > input.budget) return
      if (i === groups.length) {
        if (deficit && deficit === result.missing) return
        tick(10 + 5 * basket.lines.length)
        const candidate = solve([[basket]], input)
        if (!candidate.orders.length) return
        result.missing = deficit
        const old = result.alternative
        if (!deficit && (!old || candidate.gain > old.gain ||
            (candidate.gain === old.gain && candidate.cost < old.cost))) {
          result.alternative = candidate
        }
        return
      }
      for (const option of groups[i]) {
        tick(option.lines.length)
        const length = basket.lines.length
        let cost = base
        for (const line of option.lines) {
          basket.lines.push(line)
          cost = add(add(cost, line.goods), line.packing)
        }
        basket.value = add(basket.value, option.value)
        basket.required = add(basket.required, option.required)
        basket.covered += option.covered
        visit(i + 1, deficit + Math.max(0, required[i] - option.covered), cost)
        basket.covered -= option.covered
        basket.required -= option.required
        basket.value -= option.value
        basket.lines.length = length
      }
      visit(i + 1, deficit + required[i], base)
    }
    visit(0, 0, 0)
    return result
  })
}
