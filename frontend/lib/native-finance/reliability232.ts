import type { Receipt } from './audit230'
import { claims } from './claims229'

type Reliability = {
  name: string
  orders: number
  dated: number
  late: number | null
  short: number | null
  bad: number | null
}

function day(value: string): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value
}

function percent(count: number, eligible: number): number | null {
  return eligible < 3 ? null : Math.round(100 * count / eligible)
}

export function reliability(rows: Receipt[]): Reliability[] {
  if (!Array.isArray(rows)) throw new Error('Проверьте журнал приёмки.')
  const suppliers = new Map<string, { orders: number; dated: number; late: number; short: number; bad: number }>()
  for (const row of rows) {
    if (row?.closed === null) continue
    const name = row?.order?.name
    if (typeof name !== 'string' || !name.trim()) throw new Error('Не указан поставщик заказа.')
    if (!day(row.date) || (row.due !== null && (!day(row.due) || row.due < row.date))) {
      throw new Error('Проверьте дату заказа и срок поставки.')
    }
    // Первичная приёмка включает брак; замены и возвраты денег не меняют историю.
    const initial = claims(row)
    const counts = suppliers.get(name) ?? { orders: 0, dated: 0, late: 0, short: 0, bad: 0 }
    counts.orders++
    if (initial.short > 0) counts.short++
    if (initial.bad > 0) counts.bad++
    if (row.due !== null) {
      counts.dated++
      if (row.closed > row.due) counts.late++
    }
    suppliers.set(name, counts)
  }
  return Array.from(suppliers, ([name, c]) => ({
    name, orders: c.orders, dated: c.dated,
    late: percent(c.late, c.dated),
    short: percent(c.short, c.orders),
    bad: percent(c.bad, c.orders),
  }))
}
