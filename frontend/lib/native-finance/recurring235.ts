import type { Event234 } from './types234'

type Obligation = { id: string; label: string; first: string; amount: number; months: number }

function utc(value: string): Date {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value + 'T00:00:00Z')
    if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) return date
  }
  throw new Error('Укажите существующую дату в формате ГГГГ-ММ-ДД.')
}

export function recurring(today: string, rows: Obligation[]): Event234[] {
  const start = utc(today).getTime()
  const end = start + 89 * 86_400_000
  if (new Date(end).getUTCFullYear() > 9999) throw new Error('Период выходит за допустимый диапазон дат.')
  if (!Array.isArray(rows)) throw new Error('Ожидается список ежемесячных обязательств.')
  const seen = new Set<string>()
  const events: Event234[] = []
  for (const row of rows) {
    if (!row || typeof row.id !== 'string' || !row.id || row.id.trim() !== row.id ||
        typeof row.label !== 'string' || !row.label.trim()) {
      throw new Error('Укажите идентификатор и описание обязательства.')
    }
    if (seen.has(row.id)) throw new Error('Повтор идентификатора ежемесячного обязательства.')
    seen.add(row.id)
    if (!Number.isSafeInteger(row.amount) || row.amount <= 0) {
      throw new Error('Сумма должна быть положительным целым числом копеек в безопасном диапазоне.')
    }
    if (!Number.isInteger(row.months) || row.months < 1 || row.months > 60) {
      throw new Error('Укажите целое число месяцев от 1 до 60.')
    }
    const first = utc(row.first)
    for (let i = 0; i < row.months; i++) {
      // Day zero of the following month gives the last day of the target month.
      const due = new Date(first.getTime())
      due.setUTCMonth(first.getUTCMonth() + i + 1, 0)
      due.setUTCDate(Math.min(first.getUTCDate(), due.getUTCDate()))
      if (due.getTime() > end) break
      if (due.getTime() < start) continue
      const date = due.toISOString().slice(0, 10)
      events.push({ id: 'recurring235:' + row.id + ':' + date, date, amount: row.amount,
        label: row.label, kind: 'bill' })
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}
