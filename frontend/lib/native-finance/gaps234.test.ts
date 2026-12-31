import { gaps } from './gaps234'
import type { Day234 } from './types234'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function day(n: number, low = 100): Day234 {
  return {
    date: new Date(Date.UTC(2024, 0, n)).toISOString().slice(0, 10),
    start: 100 + n - 1, income: 100 + n - low, expense: 100 + n - 1 - low,
    low, end: 100 + n, labels: ['Платёж ' + n],
  }
}

const days = Array.from({ length: 91 }, (_, i) => day(i + 1))
const safe = gaps(days, 100)
check(safe.map(r => r.horizon).join() === '7,14,30,60,90', 'Горизонты')
check(safe.every(r => r.date === null && r.deepest === null && !r.labels.length &&
  r.gap === 0 && r.first === 0 && r.end === 100 + r.horizon), 'Равенство резерву не нарушает порог')

for (const n of [7, 14, 30, 60, 90, 91]) days[n - 1] = day(n, -n)
days[7] = day(8, -14)
const before = JSON.stringify(days)
const result = gaps(days, 100)
check(result.map(r => r.gap).join() === '107,114,130,160,190', 'Включительно до конца каждого периода')
check(result.every(r => r.date === day(7).date && r.first === 107 &&
  r.labels.join() === 'Платёж 7' && r.end === 100 + r.horizon), 'Первый внутридневной дефицит и причины')
check(result[1].deepest === day(8).date, 'Первая дата при равной глубине')
check(result[3].deepest === '2024-02-29', 'Високосный день')
check(result[4].deepest === day(90).date, 'День 91 исключён')
result[0].labels.push('Изменение')
check(result[1].labels.length === 1 && JSON.stringify(days) === before, 'Независимые списки причин')

function rejects(rows: Day234[], reserve: number) {
  try {
    gaps(rows, reserve)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-я]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки данных')
}

rejects(days, -1)
rejects(days, 0.5)
rejects([day(1), day(3)], 0)
rejects([{ ...day(1), date: '2024-02-30' }], 0)
rejects([day(1, 0.5)], 0)
rejects([day(1, -1)], Number.MAX_SAFE_INTEGER)
