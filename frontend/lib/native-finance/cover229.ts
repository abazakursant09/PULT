import { validate } from './ledger228'
import type { Cover, Live } from './types229'

function checkDate(value: string | null): void {
  if (value === null) return
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new Error('Проверьте дату в формате ГГГГ-ММ-ДД.')
  }
}

export function cover(rows: Live[]): Cover[] {
  if (!Array.isArray(rows)) throw new Error('Проверьте список заказов.')
  const totals = new Map<string, Cover>()
  for (const row of rows) {
    // Each confirmed order counts, even when its terms match another order.
    validate([row])
    checkDate(row.due)
    checkDate(row.closed)
    if (!Number.isSafeInteger(row.paid) || row.paid < 0) {
      throw new Error('Оплата должна быть целым неотрицательным числом копеек.')
    }
    if (!Array.isArray(row.bad) || row.bad.length !== row.received.length) {
      throw new Error('Число строк брака не совпадает с приёмкой.')
    }
    for (const [i, line] of row.order.lines.entries()) {
      const { product, unit, qty } = line
      const received = row.received[i]
      const bad = row.bad[i]
      if (!Number.isSafeInteger(bad) || bad < 0 || bad > received) {
        throw new Error('Брак должен быть целым числом от нуля до полученного количества.')
      }
      const key = JSON.stringify([product, unit])
      const total = totals.get(key) ?? { product, unit, accepted: 0, transit: 0 }
      total.accepted += received - bad
      if (row.closed === null) total.transit += qty - received
      if (!Number.isSafeInteger(total.accepted + total.transit)) {
        throw new Error('Суммарное количество товара превышает допустимый предел.')
      }
      totals.set(key, total)
    }
  }
  return [...totals.values()]
}
