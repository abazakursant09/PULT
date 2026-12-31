import type { Day234 } from './types234'

type Gap = {
  horizon: number
  date: string | null
  gap: number
  first: number
  deepest: string | null
  labels: string[]
  end: number
}

export function gaps(days: Day234[], reserve: number): Gap[] {
  if (!Number.isSafeInteger(reserve) || reserve < 0) {
    throw new Error('Резерв должен быть неотрицательной целой суммой в копейках.')
  }
  if (!days.length) return []

  const result: Gap[] = []
  let date: string | null = null
  let deepest: string | null = null
  let first = 0
  let gap = 0
  let labels: string[] = []
  let previous = 0
  let i = 0
  for (const horizon of [7, 14, 30, 60, 90]) {
    while (i < horizon && i < days.length) {
      const day = days[i]
      const time = Date.parse(day.date)
      if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== day.date ||
          (i > 0 && time - previous !== 86_400_000)) {
        throw new Error('Даты должны идти подряд в формате ГГГГ-ММ-ДД.')
      }
      previous = time
      if (![day.start, day.income, day.expense, day.low, day.end].every(Number.isSafeInteger)) {
        throw new Error('Суммы по дням должны быть целыми числами копеек в безопасном диапазоне.')
      }
      if (day.low < reserve) {
        const shortage = reserve - day.low
        if (!Number.isSafeInteger(shortage)) throw new Error('Дефицит превышает предел точного расчёта.')
        if (date === null) {
          date = day.date
          first = shortage
          labels = day.labels
        }
        if (shortage > gap) {
          deepest = day.date
          gap = shortage
        }
      }
      i++
    }
    result.push({ horizon, date, gap, first, deepest, labels: [...labels], end: days[i - 1].end })
  }
  return result
}
