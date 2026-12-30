import type { Day234 } from './types234'

export function adjust(
  days: Day234[], reserve: number, required: number,
): { limit: number; date: string | null; short: number } {
  if (![reserve, required].every(n => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error('Резерв и платёж должны быть целыми неотрицательными суммами в копейках.')
  }
  if (!Array.isArray(days) || !days.length) {
    throw new Error('Укажите хотя бы один день платёжного календаря.')
  }

  let floor = Number.MAX_SAFE_INTEGER
  let date: string | null = null
  for (let i = days.length - 1; i >= 0; i--) {
    const day = days[i]
    if (!day || typeof day.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) ||
        !Number.isFinite(Date.parse(day.date)) || new Date(day.date).toISOString().slice(0, 10) !== day.date ||
        (i + 1 < days.length && day.date >= days[i + 1].date)) {
      throw new Error('Укажите корректные даты по возрастанию без повторов.')
    }
    if (![day.start, day.income, day.expense, day.low, day.end].every(Number.isSafeInteger) ||
        day.income < 0 || day.expense < 0) {
      throw new Error('Проверьте остатки, поступления и расходы в целых копейках.')
    }
    // The running minimum includes every low from this date onward.
    floor = Math.min(floor, day.low)
    if (floor >= reserve && floor - reserve >= required) date = day.date
  }
  const limit = floor < reserve ? 0 : floor - reserve
  return { limit, date: floor < reserve ? null : date, short: Math.max(0, required - limit) }
}
