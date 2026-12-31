import { daily } from './daily234'
import type { Event234 } from './types234'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const today = '2024-01-01'
const bill: Event234 = { id: '01', date: today, amount: 150, label: 'Аренда', kind: 'bill' }
const receipt: Event234 = { id: '02', date: today, amount: 200, label: 'Выручка', kind: 'receipt' }
const days = daily(today, 100, [
  receipt, bill, { ...bill }, { ...receipt }, { ...bill, id: '03', amount: 20, label: 'Доставка' },
  { ...bill, id: '04', date: '2024-03-30' },
])
check(days.length === 90 && days[0].date === today && days[59].date === '2024-02-29' &&
  days[89].date === '2024-03-30', 'Окно включает сегодня и високосный день')
const first = days[0]
check(first.start === 100 && first.expense === 170 && first.low === -70 &&
  first.income === 200 && first.end === 130, 'Сначала расходы, повторы не учитываются')
check(first.labels.join('|') === 'Аренда|Доставка' && !days[1].labels.length, 'Только описания расходов')
check(days[1].start === 130 && days[1].low === 130 && days[89].end === -20, 'Перенос остатка')
check(daily('2024-12-31', 0, [])[1].date === '2025-01-01', 'Смена года')

function reject(events: Event234[], opening = 0, date = today) {
  try { daily(date, opening, events) } catch (error) {
    check(error instanceof Error && /[а-я]/i.test(error.message), 'Нужна русская ошибка')
    return
  }
  throw new Error('Ожидался отказ')
}

for (const change of [{ amount: 151 }, { label: 'Другое' }, { date: '2024-01-02' }, { kind: 'receipt' }] as const) {
  reject([bill, { ...bill, ...change }])
}
for (const date of ['2023-12-31', '2024-03-31', '2024-02-30', '2024-1-2']) reject([{ ...bill, date }])
for (const amount of [0, -1, 0.5, NaN, Number.MAX_SAFE_INTEGER + 1]) reject([{ ...bill, amount }])
reject([{ ...bill, id: '' }])
reject([{ ...bill, label: ' ' }])
reject([{ ...bill, kind: 'other' } as unknown as Event234])
reject([], 0, '2023-02-29')
reject([], 1.5)
reject([receipt], Number.MAX_SAFE_INTEGER)
reject([bill, { ...bill, id: '05', amount: Number.MAX_SAFE_INTEGER }])
