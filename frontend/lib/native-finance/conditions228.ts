import type { Input } from './types228'

export function rubles(s: string): number {
  if (typeof s !== 'string' || s.length > 17 || !/^(0|[1-9][0-9]*)([.,][0-9]{1,2})?$/.test(s)) {
    throw new Error('Введите рубли без пробелов и знака, максимум две цифры после разделителя.')
  }
  const [whole, fraction = ''] = s.split(/[.,]/)
  const amount = Number(whole + fraction.padEnd(2, '0'))
  if (!Number.isSafeInteger(amount)) throw new Error('Сумма в копейках слишком велика.')
  return amount
}

function integer(value: number, label: string, minimum = 0): void {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new Error(label + ': требуется целое число не меньше ' + minimum + ' в допустимом диапазоне.')
  }
}

function text(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0 && value.trim() === value
}

export function conditions(input: Input): void {
  if (!input || typeof input !== 'object') throw new Error('Нет данных для проверки условий.')
  integer(input.budget, 'Бюджет в копейках')
  const { terms, rates } = input
  if (!terms || typeof terms !== 'object' || Array.isArray(terms)) {
    throw new Error('Не заданы условия поставщиков.')
  }
  if (!Array.isArray(rates)) throw new Error('Не задан список цен.')

  const suppliers = new Set<string>()
  for (const [name, term] of Object.entries(terms)) {
    if (!text(name) || !term || typeof term.enabled !== 'boolean') {
      throw new Error('Проверьте название и статус поставщика.')
    }
    integer(term.minimum, 'Минимальная сумма заказа в копейках')
    integer(term.freight, 'Доставка в копейках')
    if (term.free !== null) integer(term.free, 'Порог бесплатной доставки в копейках')
    suppliers.add(name)
  }

  const tiers = new Set<string>()
  for (const rate of rates) {
    if (!rate || !text(rate.supplier) || !text(rate.article) || !text(rate.unit) || !text(rate.ref)) {
      throw new Error('Укажите поставщика, артикул, единицу измерения и источник цены.')
    }
    if (!suppliers.has(rate.supplier)) throw new Error('Нет условий поставщика: ' + rate.supplier)
    integer(rate.price, 'Цена в копейках', 1)
    integer(rate.minimum, 'Количество для применения цены', 1)
    const tier = JSON.stringify([rate.supplier, rate.article, rate.unit, rate.minimum])
    if (tiers.has(tier)) throw new Error('Повтор цены для одного поставщика, артикула, единицы и количества.')
    tiers.add(tier)
  }
}
