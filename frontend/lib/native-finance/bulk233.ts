import { capital } from './capital233'
import type { Input, Rate } from './types228'

type Bulk = {
  product: string; supplier: string; article: string
  qty: number; threshold: number; price: number
  discount: number; extra: number; benefit: number
}

function amount(n: number, min = 0): number {
  if (!Number.isSafeInteger(n) || n < min) {
    throw new Error('Проверьте суммы, количества и параметры хранения: нужны допустимые целые числа.')
  }
  return n
}

export function bulk(input: Input, days: number, bps: number, daily: number): Bulk[] {
  amount(days)
  amount(bps)
  amount(daily)
  amount(input.budget)
  const result: Bulk[] = []
  for (const need of input.needs) {
    if (!amount(need.qty)) continue
    for (const offer of need.offers) {
      const { supplier, article, qty: size, defects, available, packing } = offer
      const terms = input.terms[supplier]
      if (offer.confirmed !== true || terms?.enabled !== true) continue
      const usable = amount(size, 1) - amount(defects)
      if (usable < 0) throw new Error('Количество брака больше размера партии.')
      if (!usable || !amount(available)) continue
      const baseLots = Math.ceil(need.qty / usable)
      if (baseLots >= available) continue
      amount(packing)
      amount(terms.minimum)
      amount(terms.freight)
      if (terms.free !== null) amount(terms.free)

      const rates = input.rates.filter(r => r.supplier === supplier &&
        r.article === article && r.unit === need.unit).sort((a, b) => a.minimum - b.minimum)
      // Several price breaks can fall inside the same lot. Only the last one applies.
      const tiers = new Map<number, Rate>()
      let previous = 0
      for (const rate of rates) {
        amount(rate.price)
        if (amount(rate.minimum, 1) === previous) throw new Error('Повтор ценового порога в прайсе.')
        previous = rate.minimum
        const lots = Math.max(baseLots, Math.ceil(rate.minimum / size))
        if (lots <= available) tiers.set(lots, rate)
      }
      const base = tiers.get(baseLots)
      if (!base) continue

      function cost(lots: number, price: number): number | null {
        const goods = amount(amount(lots * size) * price)
        if (goods < terms.minimum) return null
        const freight = terms.free !== null && goods >= terms.free ? 0 : terms.freight
        const total = amount(goods + lots * packing + freight)
        return total <= input.budget ? total : null
      }
      const initial = cost(baseLots, base.price)
      if (initial === null) continue
      for (const [lots, rate] of tiers) {
        if (rate.price >= base.price) continue
        const next = cost(lots, rate.price)
        if (next === null) continue
        const qty = baseLots * size
        const threshold = lots * size
        const extra = next - initial
        const carrying = capital(Math.max(0, extra), threshold - qty, days, bps, daily)
        const benefit = -extra - amount(carrying.total)
        if (!Number.isSafeInteger(benefit)) throw new Error('Выгода выходит за пределы точного расчёта.')
        result.push({ product: need.product, supplier, article, qty, threshold, price: rate.price,
          discount: amount(qty * (base.price - rate.price)), extra, benefit })
        break
      }
    }
  }
  return result
}
