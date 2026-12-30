import { recurring } from './recurring235'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const rent = { id: '01', label: 'Аренда', first: '2024-01-31', amount: 12500, months: 4 }
const all = recurring(rent.first, [rent])
check(all.map(e => e.date).join() === '2024-01-31,2024-02-29,2024-03-31', 'Возврат к 31-му после февраля')
check(all.every(e => e.kind === 'bill' && e.amount === rent.amount && e.label === rent.label),
  'Реквизиты ежемесячного расхода')
const shifted = recurring('2024-02-29', [rent])
check(shifted.map(e => e.date).join() === '2024-02-29,2024-03-31,2024-04-30', 'Срок включает первый платёж')
check(shifted[0].id === all[1].id && shifted[1].id === all[2].id &&
  new Set(all.map(e => e.id)).size === 3, 'Стабильные идентификаторы при сдвиге окна')
const old = recurring('2023-01-01', [{ ...rent, first: '2022-12-30' }])
check(old.map(e => e.date).join() === '2023-01-30,2023-02-28,2023-03-30', 'Смена года и невисокосный февраль')

const once = { ...rent, months: 1 }
const edges = recurring('2024-01-01', [
  { ...once, first: '2024-03-30' }, { ...once, id: '02', first: '2024-03-31' },
  { ...once, id: '03', first: '2024-01-01' }, { ...once, id: '04', first: '2023-12-31' },
])
check(edges.map(e => e.date).join() === '2024-01-01,2024-03-30', 'Включены дни 0 и 89, исключены -1 и 90')
check(recurring('2024-12-31', [{ ...rent, first: '2020-01-31', months: 60 }]).length === 1,
  'Последний платёж из шестидесяти')
check(recurring(rent.first, []).length === 0, 'Пустой список')

function reject(rows: typeof rent[], today = rent.first) {
  try { recurring(today, rows) } catch (error) {
    check(error instanceof Error && /[а-я]/i.test(error.message), 'Ошибка должна быть на русском языке')
    return
  }
  throw new Error('Принято некорректное обязательство')
}
reject([rent, { ...rent }])
reject([rent, { ...rent, first: '2020-01-01' }])
reject([], '2024-02-30')
for (const months of [0, 61, 1.5, NaN]) reject([{ ...rent, months }])
for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) reject([{ ...rent, amount }])
for (const patch of [{ id: ' ' }, { label: '' }, { first: '2023-02-29' }, { first: '2024-1-01' }]) {
  reject([{ ...rent, ...patch }])
}
