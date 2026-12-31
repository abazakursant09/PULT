import type { Day234, Event234 } from './types234'

const DAY = 86_400_000
const WINDOW = 90

function utc(date: string): number {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const time = Date.parse(date + 'T00:00:00Z')
    if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date) return time
  }
  throw new Error('Укажите существующую дату в формате ГГГГ-ММ-ДД.')
}

function safe(value: number): number {
  if (!Number.isSafeInteger(value)) throw new Error('Сумма в копейках должна быть целой и в безопасном диапазоне.')
  return value
}

export function daily(today: string, opening: number, events: Event234[]): Day234[] {
  const first = utc(today)
  let balance = safe(opening)
  if (!Array.isArray(events)) throw new Error('Ожидается список платежей.')
  if (new Date(first + (WINDOW - 1) * DAY).getUTCFullYear() > 9999) {
    throw new Error('Период выходит за допустимый диапазон дат.')
  }
  const days: Day234[] = Array.from({ length: WINDOW }, (_, index) => ({
    date: new Date(first + index * DAY).toISOString().slice(0, 10),
    start: 0, income: 0, expense: 0, low: 0, end: 0, labels: [],
  }))
  const seen = new Map<string, Event234>()
  for (const event of events) {
    if (!event || typeof event.id !== 'string' || !event.id || event.id.trim() !== event.id ||
        typeof event.label !== 'string' || !event.label.trim() ||
        (event.kind !== 'bill' && event.kind !== 'receipt') || safe(event.amount) <= 0) {
      throw new Error('Проверьте идентификатор, описание, вид и положительную сумму платежа.')
    }
    const index = (utc(event.date) - first) / DAY
    if (index < 0 || index >= WINDOW) throw new Error('Дата платежа вне периода в 90 дней.')
    const prior = seen.get(event.id)
    if (prior) {
      if (prior.date !== event.date || prior.amount !== event.amount ||
          prior.kind !== event.kind || prior.label !== event.label) {
        throw new Error('Один идентификатор платежа указан с разными данными.')
      }
      continue
    }
    seen.set(event.id, event)
    const day = days[index]
    if (event.kind === 'bill') {
      day.expense = safe(day.expense + event.amount)
      day.labels.push(event.label)
    } else {
      day.income = safe(day.income + event.amount)
    }
  }
  for (const day of days) {
    day.start = balance
    day.low = safe(balance - day.expense)
    day.end = safe(day.low + day.income)
    balance = day.end
  }
  return days
}
