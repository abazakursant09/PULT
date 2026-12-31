import { match } from './match228'
import type { Input } from './types228'
import type { Cap } from './types231'

const zero = BigInt(0)
const one = BigInt(1)
const min = (a: bigint, b: bigint) => a < b ? a : b

export function ask(input: Input): Cap[] {
  const needs = input.needs.map(need => ({
    ...need, offers: need.offers.filter(o => o.confirmed === true),
  }))
  match({ ...input, needs })
  const caps: Cap[] = []
  for (const need of needs) {
    const { product, unit } = need
    const allowance = need.parts.reduce((sum, p) =>
      sum + BigInt(p.qty) * BigInt(p.net - p.target), zero)
    const limit = min(BigInt(input.budget), allowance)
    for (const offer of need.offers) {
      const { supplier, article } = offer
      const terms = input.terms[supplier]
      if (!terms.enabled) continue
      const tiers = input.rates.filter(r => r.supplier === supplier &&
        r.article === article && r.unit === unit).sort((a, b) => a.minimum - b.minimum)
      const usable = BigInt(offer.qty - offer.defects)
      const lots = usable ? (BigInt(need.qty) + usable - one) / usable : zero
      const qty = lots * BigInt(offer.qty)
      const cap: Cap = { product, unit, supplier, article, price: tiers[0].price,
        ask: null, saving: 0, reason: '' }
      caps.push(cap)
      for (const tier of tiers) {
        if (BigInt(tier.minimum) > qty) break
        cap.price = tier.price
      }
      if (qty < BigInt(tiers[0].minimum)) {
        cap.reason = usable ? 'Порог цены не достигнут. Указана справочная цена первого порога.'
          : 'В партии нет годных единиц.'
        continue
      }
      if (lots > BigInt(offer.available)) {
        cap.reason = 'Недостаточно доступных партий для всей потребности.'
        continue
      }

      const current = BigInt(cap.price)
      const room = limit - lots * BigInt(offer.packing)
      const minimum = BigInt(terms.minimum)
      const free = terms.free === null ? null : BigInt(terms.free)
      const freight = BigInt(terms.freight)
      // Test the largest whole-kopeck price in each shipping interval.
      const candidate = (upper: bigint, lower: bigint) => {
        if (upper < qty) return zero
        const price = min(current, upper / qty)
        const goods = price * qty
        return goods >= minimum && goods >= lower ? price : zero
      }
      let price = free === null ? zero : candidate(room, free)
      if (!price) {
        const paidRoom = room - freight
        price = candidate(free === null ? paidRoom : min(paidRoom, free - one), zero)
      }
      if (!price) {
        cap.reason = current * qty < minimum ? 'Сумма товаров ниже минимума поставщика.'
          : 'Нет положительной цены с учётом минимума заказа, доставки, бюджета и целевой прибыли.'
        continue
      }
      const cost = (p: bigint) => p * qty + (free !== null && p * qty >= free ? zero : freight)
      const saving = Number(cost(current) - cost(price))
      if (!Number.isSafeInteger(saving)) throw new Error('Экономия превышает предел точного расчёта в копейках.')
      cap.ask = Number(price)
      cap.saving = saving
      cap.reason = price === current ? 'Текущая цена подходит.'
        : 'Нужна скидка. Экономия учитывает изменение стоимости доставки.'
    }
  }
  return caps
}
