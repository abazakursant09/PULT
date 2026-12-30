import type { Day234 } from './types234'

function money(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Укажите неотрицательную сумму в целых копейках в пределах точного расчёта.')
  }
  return value
}

export function withdraw(days: Day234[], reserve: number, plan: number): {
  safe: number; projected: number; gap: number; date: string
} {
  if (!Array.isArray(days) || !days.length || !days[0]) {
    throw new Error('Для расчёта нужен хотя бы один день календаря.')
  }
  const required = money(money(reserve) + money(plan))
  const opening = money(days[0].start)
  let balance = opening
  let expenses = 0
  let minimum = Infinity
  let date = ''
  let previous = ''

  for (const day of days) {
    if (!day || typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) ||
        !Number.isFinite(Date.parse(day.date)) || new Date(day.date).toISOString().slice(0, 10) !== day.date ||
        day.date <= previous) {
      throw new Error('Проверьте даты календаря: нужны разные даты по возрастанию.')
    }
    previous = day.date
    expenses = money(expenses + money(day.expense))
    // Today's receipts are unavailable at the intraday low.
    const low = balance - day.expense
    const end = low + money(day.income)
    if (!Number.isSafeInteger(low) || !Number.isSafeInteger(end) ||
        day.start !== balance || day.low !== low || day.end !== end) {
      throw new Error('Остатки календаря не согласуются с поступлениями и списаниями.')
    }
    if (low < minimum) {
      minimum = low
      date = day.date
    }
    balance = end
  }

  return {
    safe: Math.max(0, opening - expenses - required),
    projected: Math.max(0, minimum - required),
    gap: money(Math.max(0, required - minimum)),
    date,
  }
}
