import { adjust } from './adjust234'
import type { Day234 } from './types234'

function day(date: string, low: number, income = 0, expense = 0): Day234 {
  return { date, start: low + expense, income, expense, low, end: low + income, labels: [] }
}

const days = [
  day('2026-01-01', 900),
  day('2026-01-02', 300, 500, 600),
  day('2026-01-03', 800),
  day('2026-01-04', 700, 0, 100),
]
const before = JSON.stringify(days)

function check(rows: Day234[], reserve: number, required: number,
               limit: number, date: string | null, short: number): void {
  const result = adjust(rows, reserve, required)
  if (result.limit !== limit || result.date !== date || result.short !== short) {
    throw new Error('Неверный расчёт платежа: ' + JSON.stringify(result))
  }
}

check(days, 100, 200, 200, '2026-01-01', 0)
check(days, 100, 600, 200, '2026-01-03', 400)
check(days, 100, 601, 200, null, 401)
check(days, 301, 100, 0, null, 100)
check(days, 300, 0, 0, '2026-01-01', 0)
check([day('2026-01-01', -1, 500), day('2026-01-02', 499)], 0, 0, 0, null, 0)
check([day('2026-01-01', Number.MAX_SAFE_INTEGER)], Number.MAX_SAFE_INTEGER, 1, 0, null, 1)
if (JSON.stringify(days) !== before) throw new Error('Изменён исходный календарь')

function reject(rows: Day234[], reserve = 0, required = 0): void {
  try {
    adjust(rows, reserve, required)
  } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка проверки календаря или сумм')
}

reject([])
reject([days[1], days[0]])
reject([days[0], days[0]])
reject([day('2026-02-29', 100)])
reject([day('2026-01-01', 1.5)])
reject(days, -1)
reject(days, 0, Number.MAX_SAFE_INTEGER + 1)
