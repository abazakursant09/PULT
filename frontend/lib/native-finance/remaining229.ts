import type { Input } from './types228'
import type { Cover, Live } from './types229'

function count(n: number, min = 0): number {
  if (!Number.isSafeInteger(n) || n < min) throw new Error('Проверьте количество и суммы в копейках.')
  return n
}

const key = (...fields: string[]) => JSON.stringify(fields)

export function remaining(input: Input, rows: Live[], covered: Cover[]): Input {
  const result = structuredClone(input)
  const coverage = new Map<string, number>()
  for (const item of covered) {
    const id = key(item.product, item.unit)
    coverage.set(id, count((coverage.get(id) ?? 0) + count(item.accepted) + count(item.transit)))
  }

  // Keep lines separate: two incomplete lots must not become a valid lot together.
  const ordered = new Map<string, number[]>()
  for (const { order } of rows) {
    for (const line of order.lines) {
      if (line.supplier !== order.name) throw new Error('Поставщик строки не совпадает с заказом.')
      const id = key(line.product, line.unit, line.supplier, line.article)
      const quantities = ordered.get(id) ?? []
      quantities.push(count(line.qty, 1))
      ordered.set(id, quantities)
    }
  }

  for (const need of result.needs) {
    for (const offer of need.offers) {
      const id = key(need.product, need.unit, offer.supplier, offer.article)
      for (const qty of ordered.get(id) ?? []) {
        if (qty % count(offer.qty, 1)) throw new Error('Количество в заказе не кратно размеру партии.')
        offer.available = Math.max(0, count(offer.available) - qty / offer.qty)
      }
    }

    const id = key(need.product, need.unit)
    let left = coverage.get(id) ?? 0
    let total = 0
    for (const part of need.parts) {
      total = count(total + count(part.qty))
      count(part.net)
      count(part.target)
    }
    if (total !== need.qty) throw new Error('Потребность не совпадает с суммой по магазинам.')
    const priority = [...need.parts].sort((a, b) => (b.net - b.target) - (a.net - a.target))
    for (const part of priority) {
      const used = Math.min(left, part.qty)
      part.qty -= used
      need.qty -= used
      left -= used
    }
    coverage.set(id, left)
    need.parts = need.parts.filter(part => part.qty > 0)
  }
  result.needs = result.needs.filter(need => need.qty > 0)
  return result
}
