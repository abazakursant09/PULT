import type { Input, Option, Order, Plan, Terms } from './types228'

function amount(n: number): number {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error('Нужны целые неотрицательные суммы в пределах точности расчёта.')
  }
  return n
}

export function solve(groups: Option[][], input: Input): Plan {
  const budget = amount(input.budget)
  let remaining = 5_000_000
  function tick() {
    if (--remaining < 0) throw new Error('Слишком много вариантов для точного расчёта. Сократите выбор.')
  }

  const rules = new Map<string, Terms>()
  const choices: Option[][] = []
  let combinations = 1
  for (const group of groups) {
    tick()
    const usable: Option[] = []
    for (const option of group) {
      tick()
      amount(option.value)
      amount(option.required)
      let base = 0
      let eligible = option.lines.length > 0
      for (const line of option.lines) {
        tick()
        const name = line.supplier
        const terms = Object.prototype.hasOwnProperty.call(input.terms, name)
          ? input.terms[name] : undefined
        if (terms?.enabled !== true) {
          eligible = false
          break
        }
        if (!rules.has(name)) {
          amount(terms.minimum)
          amount(terms.freight)
          if (terms.free !== null) amount(terms.free)
          rules.set(name, terms)
        }
        base = amount(base + amount(line.goods) + amount(line.packing))
      }
      if (eligible && base <= budget) usable.push(option)
    }
    if (!usable.length) continue
    combinations *= usable.length + 1
    if (combinations > 500_000) throw new Error('Слишком много сочетаний для точного расчёта.')
    choices.push(usable)
  }

  let best: Plan = { orders: [], cost: 0, gain: 0 }
  const selected: Option[] = []

  function evaluate() {
    const orders = new Map<string, Order>()
    let value = 0
    let required = 0
    let cost = 0
    for (const option of selected) {
      tick()
      value = amount(value + option.value)
      required = amount(required + option.required)
      for (const line of option.lines) {
        tick()
        const name = line.supplier
        let order = orders.get(name)
        if (!order) {
          order = { name, lines: [], goods: 0, packing: 0, shipping: 0 }
          orders.set(name, order)
        }
        order.lines.push(line)
        order.goods = amount(order.goods + line.goods)
        order.packing = amount(order.packing + line.packing)
      }
    }
    // Freight can disappear as orders grow, so check thresholds only on complete plans.
    for (const order of orders.values()) {
      tick()
      const terms = rules.get(order.name)!
      if (order.goods < terms.minimum) return
      if (terms.free === null || order.goods < terms.free) order.shipping = terms.freight
      cost = amount(cost + order.goods + order.packing + order.shipping)
      if (cost > budget) return
    }
    const gain = value - cost
    if (gain < required) return
    // Equal gains prefer lower cost, then the first combination in input order.
    if (gain > best.gain || (gain === best.gain && cost < best.cost)) {
      best = { orders: [...orders.values()], cost, gain }
    }
  }

  function visit(index: number) {
    tick()
    if (index === choices.length) return evaluate()
    for (const option of choices[index]) {
      selected.push(option)
      visit(index + 1)
      selected.pop()
    }
    visit(index + 1)
  }
  visit(0)
  return best
}
