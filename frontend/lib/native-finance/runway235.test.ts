import { runway } from './runway235'
import type { Event234 } from './types234'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const today = '2024-02-28'
function event(id: string, date: string, amount: number, kind: Event234['kind'] = 'bill'): Event234 {
  return { id, date, amount, kind, label: id }
}

const events = [
  event('А', today, 100, 'receipt'),
  event('Б', '2024-02-29', 80),
  event('В', '2024-03-01', 60),
  event('Г', '2024-03-02', 10),
]
const before = JSON.stringify(events)
const [base, late, none] = runway(today, 100, 50, events, 1)
check(base.days === 90 && base.date === null && base.gap === 0, 'Остаток равен резерву')
check(late.days === 1 && late.date === '2024-02-29' && late.gap === 30, 'Списание раньше поступления')
check(none.days === 1 && none.date === late.date && none.gap === 100, 'Максимум позже первого дефицита')
check(before === JSON.stringify(events), 'Исходные события не должны меняться')

const immediate = runway(today, 50, 50, [events[0], event('Д', today, 5)], 0)
check(immediate.every(r => r.days === 0 && r.date === today && r.gap === 5), 'Дефицит в первый день')
const edge = [event('Е', '2024-01-01', 10, 'receipt'), event('Ж', '2024-03-30', 10)]
const last = runway('2024-01-01', 0, 0, edge, 90)
check(last[0].days === 90 && last[1].days === 89 && last[1].date === '2024-03-30' &&
  last[1].gap === 10, 'Поступление за пределами периода исключается')
check(runway('2024-01-01', 0, 0, edge, 88)[1].days === 90, 'Поступление до последнего дня')
check(runway(today, 100, 50, events, 0)[1].gap === 0, 'Нулевая задержка')

function rejects(opening: number, reserve: number, delay: number) {
  try {
    runway(today, opening, reserve, [], delay)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-я]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки')
}
rejects(0, -1, 0)
rejects(0, 0, -1)
rejects(0, 0, 1.5)
rejects(-1, Number.MAX_SAFE_INTEGER, 0)
