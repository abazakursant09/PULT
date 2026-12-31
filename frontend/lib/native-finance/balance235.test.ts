import { balance } from './balance235'
import type { Event234 } from './types234'

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка расчёта остатка.')
}

function rejects(...args: Parameters<typeof balance>): void {
  try {
    balance(...args)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const receipt: Event234 = { id: 'r', date: '2024-02-29', amount: 125, label: 'Выплата', kind: 'receipt' }
const bill: Event234 = { id: 'b', date: '2024-03-01', amount: 50, label: 'Доставка', kind: 'bill' }
const plan = { ...bill, id: 'new', amount: 300, label: 'Новый план с хранением' }
const events = [bill, receipt, plan]
const before = JSON.stringify(events)
const result = balance(100, 200, events)
check(result.incoming === 125 && result.outgoing === 350)
check(result.projected === -125 && result.withStock === 75)
check(JSON.stringify(events) === before)
check(balance(100, null, events).withStock === null)
check(balance(100, 0, events).withStock === -125)
check(balance(500, 20, []).withStock === 520)

const max = Number.MAX_SAFE_INTEGER
check(balance(max, 0, [receipt, { ...bill, amount: 125 }]).projected === max)
rejects(max, null, [receipt])
rejects(max, 1, [])
rejects(0, null, [receipt, { ...receipt, id: 'r2', amount: max }])
rejects(0, null, [bill, { ...plan, amount: max }])
rejects(0, null, [bill, bill])
rejects(0, null, [bill, { ...receipt, id: bill.id }])
for (const value of [-1, 0.5, NaN, Infinity, max + 1]) {
  rejects(value, null, [])
  rejects(0, value, [])
  rejects(0, null, [{ ...receipt, amount: value }])
}
for (const date of ['2023-02-29', '2024-04-31', '2024-2-01', '01.02.2024', '']) {
  rejects(0, null, [{ ...bill, date }])
}
rejects(0, null, [{ ...bill, amount: 0 }])
rejects(0, null, [{ ...bill, id: ' ' }])
rejects(0, null, [{ ...bill, label: '' }])
rejects(0, null, [{ ...bill, kind: 'other' } as unknown as Event234])
