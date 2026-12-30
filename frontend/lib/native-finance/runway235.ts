import { daily } from './daily234'
import type { Event234 } from './types234'

type Scenario = { label: string; days: number; date: string | null; gap: number }

export function runway(today: string, opening: number, reserve: number, events: Event234[],
  delay: number): Scenario[] {
  if (!Number.isSafeInteger(reserve) || reserve < 0) {
    throw new Error('Укажите неотрицательный резерв в целых копейках.')
  }
  if (!Number.isSafeInteger(delay) || delay < 0) {
    throw new Error('Задержка должна быть целым неотрицательным числом дней.')
  }

  const baseline = daily(today, opening, events)
  const dates = new Map(baseline.map((day, i) => [day.date, i]))
  const delayed: Event234[] = []
  const bills: Event234[] = []
  for (const event of events) {
    if (event.kind === 'bill') {
      bills.push(event)
      delayed.push(event)
    } else {
      const index = dates.get(event.date)!
      if (delay < baseline.length - index) {
        delayed.push({ ...event, date: baseline[index + delay].date })
      }
    }
  }

  function summarize(label: string, calendar: typeof baseline): Scenario {
    const first = calendar.findIndex(day => day.low < reserve)
    const gap = Math.max(0, ...calendar.map(day => reserve - day.low))
    if (!Number.isSafeInteger(gap)) throw new Error('Дефицит превышает предел точного расчёта.')
    return {
      label, days: first < 0 ? calendar.length : first,
      date: first < 0 ? null : calendar[first].date, gap,
    }
  }

  return [
    summarize('Базовый сценарий', baseline),
    summarize(`Задержка поступлений на ${delay} дн.`, daily(today, opening, delayed)),
    summarize('Без поступлений', daily(today, opening, bills)),
  ]
}
