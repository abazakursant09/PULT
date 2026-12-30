import { validate } from './ledger228'
import type { Line } from './types228'
import type { Live } from './types229'

type Rating = {
  name: string; orders: number; onTime: number; dated: number
  quality: number; amount: number; priceIndex: number | null
}

function add(a: number, b: number): number {
  const sum = a + b
  if (!Number.isSafeInteger(sum)) throw new Error('Сумма или количество превышает допустимый предел.')
  return sum
}

function checkDate(day: string): void {
  if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day) ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) {
    throw new Error('Проверьте дату закрытия и срок поставки.')
  }
}

function articleKey(line: Line): string {
  return JSON.stringify([line.article.trim(), line.unit.trim()])
}

function summarize(name: string, rows: Live[]): Rating {
  let amount = 0, ordered = 0, accepted = 0, dated = 0, onTime = 0
  const prices = new Map<string, Map<string, number | null>>()
  for (const row of rows) {
    const { order, received, bad, date, closed, due } = row
    if (closed === null) continue
    checkDate(closed)
    if (due !== null) {
      checkDate(due)
      dated++
      if (closed <= due) onTime++
    }
    if (!Array.isArray(bad) || bad.length !== order.lines.length) {
      throw new Error('Проверьте строки брака в заказе.')
    }
    amount = add(amount, order.goods + order.packing + order.shipping)
    order.lines.forEach((line, i) => {
      if (!Number.isSafeInteger(bad[i]) || bad[i] < 0 || bad[i] > received[i]) {
        throw new Error('Брак не может превышать принятое количество.')
      }
      ordered = add(ordered, line.qty)
      accepted = add(accepted, received[i] - bad[i])
      const key = articleKey(line)
      const history = prices.get(key) ?? new Map<string, number | null>()
      // Different prices on one date have no reliable chronological order.
      history.set(date, history.has(date) && history.get(date) !== line.price ? null : line.price)
      prices.set(key, history)
    })
  }

  // Fixed basket: one unit of each comparable article at both endpoints.
  let first = 0, last = 0
  for (const history of prices.values()) {
    const dates = Array.from(history.keys()).sort()
    if (dates.length < 2) continue
    const start = history.get(dates[0])
    const end = history.get(dates[dates.length - 1])
    if (!start || end == null) continue
    first = add(first, start)
    last = add(last, end)
  }
  return { name, orders: rows.length, dated, onTime, amount,
    quality: Math.round(100 * accepted / ordered),
    priceIndex: first ? Math.round(100 * last / first) : null }
}

export function rating(rows: Live[]): Rating[] {
  const groups = new Map<string, Live[]>()
  for (const row of rows) {
    if (row.closed === null) continue
    validate([row])
    const name = row.order.name
    const group = groups.get(name) ?? []
    group.push(row)
    groups.set(name, group)
  }
  const punctuality = (r: Rating) => r.dated ? r.onTime / r.dated : -1
  return Array.from(groups, ([name, group]) => summarize(name, group))
    .sort((a, b) => b.quality - a.quality || punctuality(b) - punctuality(a) ||
      a.name.localeCompare(b.name, 'ru'))
}
