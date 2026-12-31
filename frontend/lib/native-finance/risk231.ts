import type { Input } from './types228'
import type { Stat } from './types231'

function key(...fields: string[]): string {
  if (fields.some(s => typeof s !== 'string' || !s || s.trim() !== s)) {
    throw new Error('Проверьте поставщика, артикул, товар и единицу измерения.')
  }
  return JSON.stringify(fields)
}

function count(n: number, min = 0): boolean {
  return Number.isSafeInteger(n) && n >= min
}

export function risk(input: Input, stats: Stat[], deadline: number | null): Input {
  if (deadline !== null && !count(deadline)) {
    throw new Error('Укажите срок в целых неотрицательных днях.')
  }
  if (!input || !input.terms || !Array.isArray(input.needs) || !Array.isArray(stats)) {
    throw new Error('Проверьте потребности, условия и историю поставок.')
  }
  const history = new Map<string, Stat>()
  for (const stat of stats) {
    if (!stat || !count(stat.orders, 1) || !count(stat.qty, 1) || !count(stat.usable) ||
        stat.usable > stat.qty || !Number.isFinite(stat.days) || stat.days < 0 ||
        stat.days > Number.MAX_SAFE_INTEGER) {
      throw new Error('Проверьте число заказов, количество годных единиц и срок поставки.')
    }
    const id = key(stat.supplier, stat.article, stat.product, stat.unit)
    if (history.has(id)) throw new Error('Повтор статистики для одного предложения.')
    history.set(id, stat)
  }

  const result = structuredClone(input)
  for (const need of result.needs) {
    if (!need || !Array.isArray(need.offers)) throw new Error('Проверьте список предложений.')
    for (const offer of need.offers) {
      const terms = offer && result.terms[offer.supplier]
      if (!terms || typeof terms.enabled !== 'boolean' || typeof offer.confirmed !== 'boolean') {
        throw new Error('Проверьте условия поставщика и подтверждение предложения.')
      }
      if (!terms.enabled || !offer.confirmed) continue
      if (!count(offer.qty, 1) || !count(offer.defects) || offer.defects > offer.qty ||
          !count(offer.available)) {
        throw new Error('Проверьте размер партии, брак и доступность.')
      }
      const stat = history.get(key(offer.supplier, offer.article, need.product, need.unit))
      if (deadline !== null && (!stat || stat.days > deadline)) offer.available = 0
      if (!stat) continue

      // Ceiling division stays exact even when the intermediate product exceeds 2^53.
      const total = BigInt(stat.qty)
      const lost = BigInt(offer.qty) * (total - BigInt(stat.usable))
      const defects = Number((lost + total - BigInt(1)) / total)
      offer.defects = Math.max(offer.defects, defects)
    }
  }
  return result
}
