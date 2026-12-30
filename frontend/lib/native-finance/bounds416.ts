import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import type { Context, Insight, Outcome } from './types250'

const categories = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }
const minimum = 3

function problem(rows: Outcome[]): string | null {
  const seen = new Set<string>()
  for (const row of rows) {
    if (typeof row.actual !== 'bigint' || typeof row.expected !== 'bigint' ||
        typeof row.period !== 'string' || !row.period.trim()) return 'Не хватает факта, прогноза или периода.'
    if (seen.has(row.period)) return 'Период повторяется: ' + row.period + '.'
    seen.add(row.period)
  }
  if (rows.length < minimum) return 'Для сравнения нужны хотя бы три разных периода.'
  const periods = [...seen].sort()
  try {
    for (let i = 1; i < periods.length; i++) {
      const { beforeDays, afterDays } = normalize([periods[i - 1], periods[i]], [])
      if (beforeDays !== afterDays) return 'Периоды разной длительности.'
    }
  } catch {
    return 'Проверьте даты и пересечения периодов.'
  }
  return null
}

export function bounds416(ctx: Context): Insight[] {
  const groups = new Map<string, { store: string; sku: string; kind: Outcome['kind']; rows: Outcome[] }>()
  for (const { shop, row, outcomes } of ctx.entries) {
    const { sku, unit } = row.item
    for (const outcome of outcomes) {
      const kind = outcome.kind
      if (kind !== 'price' && kind !== 'ads' && kind !== 'freight') continue
      const key = JSON.stringify([shop.market, shop.id, sku, unit, kind])
      const group = groups.get(key) ?? { store: shop.id, sku, kind, rows: [] }
      group.rows.push(outcome)
      groups.set(key, group)
    }
  }
  const result: Insight[] = []
  for (const { store, sku, kind, rows } of groups.values()) {
    const title = categories[kind] + ' · личный диапазон изменения вклада'
    const base = { group: 'Разбор', store, sku, title, amount: null }
    const issue = problem(rows)
    if (issue) {
      result.push({ ...base, status: 'hold', detail: 'Записей: ' + rows.length + '. ' + issue,
        action: 'Сверьте один прогноз и факт на период для этого SKU и вида решения. Нужны периоды равной длины.' })
      continue
    }
    let low = rows[0].actual, high = low, total = 0n, error = 0n
    for (const { actual, expected } of rows) {
      if (actual < low) low = actual
      if (actual > high) high = actual
      total += actual
      const delta = actual - expected
      error += delta < 0n ? -delta : delta
    }
    const count = BigInt(rows.length)
    result.push({ ...base, status: 'fact',
      detail: 'Наблюдений: ' + count + '. Минимум ' + rub(low, true) + ', среднее ' +
        rub(round(total, count), true) + ', максимум ' + rub(high, true) +
        '. Средняя абсолютная ошибка прогноза: ' + rub(round(error, count)) + '.',
      action: 'Сверьте условия прошлых решений. Это наблюдения, а не доказательство причины или гарантия. Варианты не складывайте.' })
  }
  return result
}
