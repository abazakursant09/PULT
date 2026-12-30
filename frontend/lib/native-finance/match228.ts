import type { Input } from './types228'

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message)
}

function name(value: string): boolean {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
}

function count(value: number, minimum = 0): boolean {
  return Number.isSafeInteger(value) && value >= minimum
}

function key(...fields: string[]): string {
  return JSON.stringify(fields)
}

export function match(input: Input): void {
  check(input && Array.isArray(input.needs) && Array.isArray(input.rates)
    && input.terms && typeof input.terms === 'object' && !Array.isArray(input.terms),
  'Проверьте список потребностей, прайс и условия поставщиков.')
  check(count(input.budget), 'Укажите бюджет в целых копейках.')

  const enabled = new Set<string>()
  for (const [supplier, terms] of Object.entries(input.terms)) {
    check(name(supplier) && terms && typeof terms.enabled === 'boolean',
      'Проверьте поставщика и признак его участия.')
    if (!terms.enabled) continue
    check(count(terms.minimum) && count(terms.freight) && (terms.free === null || count(terms.free)),
      'Проверьте минимальную сумму заказа и условия доставки.')
    enabled.add(supplier)
  }

  const rates = new Map<string, Set<number>>()
  for (const rate of input.rates) {
    check(rate && Object.prototype.hasOwnProperty.call(input.terms, rate.supplier),
      'Для строки прайса не указаны условия поставщика.')
    if (!enabled.has(rate.supplier)) continue
    check(name(rate.article) && name(rate.unit) && name(rate.ref)
      && count(rate.price, 1) && count(rate.minimum, 1), 'Проверьте реквизиты, цену и порог в прайсе.')
    const id = key(rate.supplier, rate.article, rate.unit)
    const tiers = rates.get(id) ?? new Set<number>()
    check(!tiers.has(rate.minimum), 'Повтор ценового порога для одного артикула и единицы.')
    tiers.add(rate.minimum)
    rates.set(id, tiers)
  }

  const products = new Set<string>()
  const shops = new Set<string>()
  const articles = new Map<string, string>()
  for (const need of input.needs) {
    check(need && name(need.product) && name(need.unit) && count(need.qty, 1)
      && Array.isArray(need.parts) && Array.isArray(need.offers), 'Проверьте товар, единицу и потребность.')
    check(!products.has(need.product), 'Объедините повторные потребности одного товара.')
    products.add(need.product)
    let total = 0
    for (const part of need.parts) {
      check(part && name(part.market) && name(part.store) && name(part.sku) && count(part.qty, 1),
        'Проверьте площадку, магазин, артикул и количество.')
      const local = key(part.market, part.store, part.sku)
      check(!shops.has(local), 'Артикул одного магазина повторяется в потребности.')
      shops.add(local)
      check(count(part.net) && count(part.target) && part.target <= part.net,
        'Проверьте чистую выручку и целевую прибыль в копейках.')
      total += part.qty
    }
    check(total === need.qty, 'Сумма количеств по магазинам не совпадает с потребностью.')

    const suppliers = new Set<string>()
    for (const offer of need.offers) {
      check(offer && name(offer.supplier) && Object.prototype.hasOwnProperty.call(input.terms, offer.supplier),
        'Для предложения не указаны условия поставщика.')
      if (!enabled.has(offer.supplier)) continue
      check(offer.confirmed === true, 'Подтвердите соответствие товара артикулу поставщика.')
      check(!suppliers.has(offer.supplier), 'Для товара повторяется предложение одного поставщика.')
      suppliers.add(offer.supplier)
      check(name(offer.article) && rates.has(key(offer.supplier, offer.article, need.unit)),
        'В прайсе нет точного совпадения поставщика, артикула и единицы.')
      const article = key(offer.supplier, offer.article)
      check(!articles.has(article) || articles.get(article) === need.product,
        'Один артикул поставщика связан с разными товарами.')
      articles.set(article, need.product)
      check(count(offer.qty, 1) && count(offer.defects) && offer.defects <= offer.qty
        && count(offer.available) && count(offer.packing), 'Проверьте количество, брак, доступность и упаковку.')
    }
  }
}
