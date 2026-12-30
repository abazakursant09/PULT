import { record, receive, validate } from './ledger228'
import type { Order } from './types228'

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown): void {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки данных.')
}

const date = '2024-02-29'
const order: Order = {
  name: 'Тест', goods: 1000, packing: 30, shipping: 90,
  lines: ['001', '002'].map(article => ({
    supplier: 'Тест', article, unit: 'шт.', price: 100, minimum: 1, ref: 'Лист 1',
    product: 'SKU-' + article, qty: 5, good: 4, goods: 500, packing: 15,
  })),
}

validate([])
const first = record([], order, date)
order.lines[0].ref = 'Лист 2'
check(first[0].order.lines[0].ref === 'Лист 1', 'Изменился снимок заказа.')
const accepted = receive(first, 0, 1, 5)
const corrected = receive(accepted, 0, 1, 2)
check(first[0].received.join() === '0,0', 'Изменена исходная приёмка.')
check(accepted[0].received.join() === '0,5', 'Допустима приёмка всего заказа.')
check(corrected[0].received.join() === '0,2', 'Приёмка должна заменять количество.')
check(receive(corrected, 0, 1, 0)[0].received[1] === 0, 'Не удалось обнулить приёмку.')

const duplicate = record(corrected, { ...order, lines: [...order.lines].reverse() }, '2024-03-01')
check(duplicate.length === 1 && duplicate[0].date === date &&
  duplicate[0].received.join() === '0,2', 'Дубль изменил журнал.')
const second = record(corrected, { ...order, shipping: 0 }, date)
check(second.length === 2 && corrected.length === 1, 'Отличающийся заказ не добавлен.')
validate(receive(second, 1, 0, 3))

for (const qty of [-1, 1.5, 6, NaN, Infinity]) {
  rejects(() => receive(first, 0, 0, qty))
  rejects(() => validate([{ ...first[0], received: [qty, 0] }]))
}
for (const index of [-1, 0.5, 2, NaN]) {
  rejects(() => receive(first, index, 0, 1))
  rejects(() => receive(first, 0, index, 1))
}
rejects(() => record([], order, '2025-02-29'))
rejects(() => record([], { ...order, goods: 999 }, date))
rejects(() => record([], { ...order, name: 'Другой' }, date))
rejects(() => validate([...first, ...corrected]))
rejects(() => validate([{ ...first[0], received: [0] }]))
rejects(() => validate([{ ...first[0], date: 'вчера' }]))
