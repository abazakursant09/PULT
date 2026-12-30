import type { Input } from './types228'
import type { Fact } from './types231'

type Change = {
  product: string; supplier: string; article: string
  old: number; price: number; qty: number; delta: number
}

function key(product: string, supplier: string, article: string, unit: string): string {
  return JSON.stringify([product, supplier, article, unit])
}

export function trend(facts: Fact[], input: Input): Change[] {
  const confirmed = new Set<string>()
  for (const need of input.needs) {
    for (const offer of need.offers) {
      if (offer.confirmed === true && input.terms[offer.supplier]?.enabled === true) {
        confirmed.add(key(need.product, offer.supplier, offer.article, need.unit))
      }
    }
  }

  const latest = new Map<string, { fact: Fact; ambiguous: boolean }>()
  for (const fact of facts) {
    const id = key(fact.product, fact.supplier, fact.article, fact.unit)
    if (!confirmed.has(id)) continue
    const last = latest.get(id)
    if (!last || fact.date > last.fact.date) {
      latest.set(id, { fact, ambiguous: false })
    } else if (fact.date === last.fact.date &&
        (fact.price !== last.fact.price || fact.qty !== last.fact.qty)) {
      last.ambiguous = true
    }
  }

  const changes: Change[] = []
  for (const { fact, ambiguous } of latest.values()) {
    if (ambiguous) continue
    const { product, supplier, article, unit, qty, price: old } = fact
    if (!Number.isSafeInteger(qty) || qty <= 0 || !Number.isSafeInteger(old) || old < 0) {
      throw new Error('Проверьте количество и цену закрытого заказа.')
    }
    // Reprice the purchased volume, not usable units or the current demand.
    let minimum = 0
    let price: number | null = null
    for (const rate of input.rates) {
      if (rate.supplier !== supplier || rate.article !== article || rate.unit !== unit) continue
      if (!Number.isSafeInteger(rate.minimum) || rate.minimum < 1 ||
          !Number.isSafeInteger(rate.price) || rate.price < 0) {
        throw new Error('Проверьте ценовую ступень поставщика.')
      }
      if (rate.minimum > qty || rate.minimum < minimum) continue
      if (rate.minimum === minimum && rate.price !== price) {
        price = null
      } else if (rate.minimum > minimum) {
        minimum = rate.minimum
        price = rate.price
      }
    }
    if (price === null) continue
    const delta = (price - old) * qty
    if (!Number.isSafeInteger(delta)) throw new Error('Изменение стоимости превышает предел точного расчёта.')
    changes.push({ product, supplier, article, old, price, qty, delta })
  }
  return changes
}
