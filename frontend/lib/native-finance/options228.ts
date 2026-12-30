import type { Input, Line, Need, Option } from './types228'

export function options(need: Need, input: Input): Option[] {
  let remaining = 100_000
  function tick(work = 1) {
    remaining -= work
    if (remaining < 0) throw new Error('Слишком много вариантов закупки. Сократите число поставщиков или партий.')
  }
  const parts = [...need.parts].sort((a, b) => (b.net - b.target) - (a.net - a.target))
  const choices = need.offers
    .filter(o => o.confirmed && input.terms[o.supplier]?.enabled && o.available > 0 && o.qty > o.defects)
    .map(offer => {
      const tiers = input.rates.filter(rate => {
        tick()
        return rate.supplier === offer.supplier && rate.article === offer.article && rate.unit === need.unit
      }).sort((a, b) => a.minimum - b.minimum)
      return { offer, tiers, usable: offer.qty - offer.defects }
    })
  const result: Option[] = []
  const lines: Line[] = []

  function visit(start: number, good: number, smallest: number, cost: number) {
    for (let i = start; i < choices.length; i++) {
      const { offer, tiers, usable } = choices[i]
      const limit = Math.min(offer.available, Math.ceil((need.qty - good) / usable))
      let tier = -1
      for (let lots = 1; lots <= limit; lots++) {
        tick(lines.length + 1)
        const total = good + lots * usable
        const minLot = Math.min(smallest, usable)
        // A full split must not include a lot removable without losing coverage.
        if (total - minLot >= need.qty) break
        const qty = lots * offer.qty
        if (!Number.isSafeInteger(qty) || !Number.isSafeInteger(total)) {
          throw new Error('Слишком большое количество товара.')
        }
        while (tier + 1 < tiers.length && tiers[tier + 1].minimum <= qty) tier++
        if (tier < 0) continue
        const rate = tiers[tier]
        const goods = qty * rate.price
        const packing = lots * offer.packing
        const nextCost = cost + goods + packing
        if (nextCost > input.budget) continue // A later price tier may still fit.
        if (!Number.isSafeInteger(nextCost)) throw new Error('Слишком большая стоимость закупки.')
        lines.push({ ...rate, product: need.product, qty, good: lots * usable, goods, packing })
        const covered = Math.min(total, need.qty)
        let left = covered, value = 0, required = 0
        for (const part of parts) {
          tick()
          const used = Math.min(left, part.qty)
          value += used * part.net
          required += used * part.target
          left -= used
          if (!left) break
        }
        if (!Number.isSafeInteger(value) || !Number.isSafeInteger(required)) {
          throw new Error('Слишком большая сумма выручки или целевой прибыли.')
        }
        if (!left && value - nextCost >= required) {
          result.push({ lines: [...lines], value, required, covered })
        }
        // A profitable supplier can offset a below-target partial line.
        if (total < need.qty) visit(i + 1, total, minLot, nextCost)
        lines.pop()
      }
    }
  }

  if (need.qty > 0) visit(0, 0, Infinity, 0)
  return result
}
