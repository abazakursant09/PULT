import type { PulseShop } from './types'
import type { Row236 } from './types236'

function validDay(day: string): boolean {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day
}

export function stock(shops: PulseShop[], values: Record<string, Row236[]>): {
  amount: number | null; date: string | null; missing: string[]
} {
  const missing: string[] = []
  const dates = new Set<string>()
  const seen = new Set<string>()
  const limit = BigInt(Number.MAX_SAFE_INTEGER)
  let total = BigInt(0)
  if (!shops.length) missing.push('Нет магазинов для оценки остатков.')

  for (const shop of shops) {
    const label = (shop.market ? shop.market.toUpperCase()+' · ' : '')+(shop.label || shop.id)
    const basis = shop.profitBasis
    if (!basis?.length) {
      missing.push(label + ': нет списка товаров для оценки остатков.')
      continue
    }
    const rows = Object.prototype.hasOwnProperty.call(values, shop.id) ? values[shop.id] : undefined
    if (!Array.isArray(rows)) {
      missing.push(label + ': нет данных о себестоимости.')
      continue
    }
    const byItem = new Map(rows.map(row => [row.item, row]))
    if (byItem.size !== rows.length || rows.length !== basis.length) {
      missing.push(label + ': проверьте повторы и состав строк себестоимости.')
    }
    for (const item of basis) {
      const key = JSON.stringify([shop.id, item.sku])
      const source = label + ' · SKU ' + item.sku
      if (!shop.id.trim() || !item.sku.trim() || seen.has(key)) {
        missing.push(source + ': отсутствует или повторяется код магазина и товара.')
        continue
      }
      seen.add(key)
      const data = item.assortment
      if (!data || !validDay(data.asOf) || !Number.isSafeInteger(data.stock) || data.stock < 0 ||
          !Number.isSafeInteger(data.reserved) || data.reserved < 0 || data.reserved > data.stock) {
        missing.push(source + ': проверьте физический остаток, резерв и дату снимка.')
        continue
      }
      dates.add(data.asOf)
      const row = byItem.get(item)
      if (!row || row.ready !== true || typeof row.cost !== 'bigint' ||
          row.cost < BigInt(0) || row.cost > limit) {
        missing.push(source + ': не подтверждена текущая себестоимость.')
        continue
      }
      // Физический остаток уже включает резерв. Товар в пути ещё не на складе.
      total += BigInt(data.stock) * row.cost
    }
  }
  if (dates.size > 1) missing.push('Остатки относятся к разным датам. Нужен единый день сверки.')
  if (total > limit) missing.push('Стоимость остатков превышает предел точного расчёта в копейках.')
  if (missing.length) return { amount: null, date: null, missing }
  return { amount: Number(total), date: [...dates][0], missing }
}
