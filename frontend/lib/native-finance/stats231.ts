import type { Fact, Stat } from './types231'

function valid(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0
}

export function stats(facts: Fact[]): Stat[] {
  if (!Array.isArray(facts)) throw new Error('Ожидается список фактов поставок.')
  const groups = new Map<string, { stat: Stat; durations: number[] }>()
  for (const fact of facts) {
    if (!fact || ![fact.supplier, fact.article, fact.product, fact.unit].every(
      value => typeof value === 'string' && value.trim().length > 0
    )) throw new Error('Укажите поставщика, артикул, товар и единицу измерения.')
    const { supplier, article, product, unit, qty, usable, cost, price, days, late } = fact
    if (![qty, usable, cost, price, days].every(valid) || qty === 0 || usable > qty ||
        (late !== null && !valid(late))) {
      throw new Error('Проверьте количество, стоимость и сроки поставки.')
    }
    const key = JSON.stringify([supplier, article, product, unit])
    let group = groups.get(key)
    if (!group) {
      group = {
        stat: { supplier, article, product, unit, orders: 0, qty: 0, usable: 0, cost: 0,
          perGood: null, days: 0, late: 0, dated: 0 },
        durations: [],
      }
      groups.set(key, group)
    }
    const { stat, durations } = group
    stat.orders++
    stat.qty += qty
    stat.usable += usable
    stat.cost += cost
    if (!valid(stat.qty) || !valid(stat.cost)) throw new Error('Итоги поставок превышают допустимый диапазон.')
    if (late !== null) {
      stat.dated++
      if (late > 0) stat.late++
    }
    durations.push(days)
  }

  const result: Stat[] = []
  for (const { stat, durations } of groups.values()) {
    if (stat.usable > 0) {
      const remainder = stat.cost % stat.usable
      stat.perGood = (stat.cost - remainder) / stat.usable + Number(remainder >= stat.usable / 2)
    }
    durations.sort((a, b) => a - b)
    const lo = durations[Math.floor((durations.length - 1) / 2)]
    const hi = durations[Math.floor(durations.length / 2)]
    stat.days = lo + Math.ceil((hi - lo) / 2)
    result.push(stat)
  }
  return result.sort((a, b) => (a.perGood ?? Infinity) - (b.perGood ?? Infinity))
}
