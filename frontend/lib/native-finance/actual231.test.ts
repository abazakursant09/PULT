import { actual } from './actual231'
import type { Receipt } from './audit230'

function sample(): Receipt {
  const lines = [100, 200, 300].map((price, i) => ({
    supplier: 'Тест', article: String(i), product: 'Товар ' + i, unit: 'шт',
    price, qty: 2, minimum: 1, ref: 'Прайс', good: 2, goods: price * 2, packing: i,
  }))
  return {
    order: { name: 'Тест', lines, goods: 1200, packing: 3, shipping: 5 },
    date: '2024-02-28', closed: '2024-03-02', due: '2024-03-01', paid: 400,
    received: [2, 1, 2], bad: [1, 0, 1], recovery: { refund: 103, replaced: [1, 0, 0] },
  }
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

function rejects(row: Receipt): void {
  try {
    actual([row])
  } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки приёмки.')
}

const row = sample()
const before = JSON.stringify(row)
const facts = actual([{ ...row, closed: null }, row])
// Доставка 1/2/2, возврат после замены 0/41/62.
check(facts.map(f => f.cost).join() === '201,362,542', 'Неверное распределение по строкам.')
check(facts.reduce((sum, f) => sum + f.cost, 0) === 1105, 'Не сошлась стоимость заказа.')
check(facts.map(f => f.usable).join() === '2,1,1', 'Замена должна увеличивать только годное количество.')
check(facts.every(f => f.days === 3 && f.late === 1), 'Ошибка расчёта срока через 29 февраля.')
check(JSON.stringify(row) === before, 'Изменён исходный заказ.')

const single = actual([{ ...row, due: null, recovery: { refund: 300, replaced: [1, 1, 0] } }])
check(single[2].cost === 304 && single.every(f => f.late === null), 'Возврат по одной позиции.')
const noRefund = actual([{ ...row, due: '2024-03-03', recovery: undefined }])
check(noRefund.every(f => f.late === 0) && noRefund[0].usable === 1, 'Приёмка без замен.')

const tie = sample()
tie.order.lines = tie.order.lines.slice(0, 2).map(l => ({ ...l, price: 100, goods: 200 }))
Object.assign(tie.order, { goods: 400, packing: 1, shipping: 1 })
tie.received = [2, 2]
tie.bad = [0, 0]
tie.recovery = undefined
check(actual([tie]).map(f => f.cost).join() === '201,201', 'При равных остатках важен порядок строк.')
rejects({ ...row, recovery: { refund: 501, replaced: [1, 0, 0] } })
rejects({ ...row, recovery: { refund: 0, replaced: [2, 0, 0] } })
rejects({ ...row, closed: '2024-02-30' })
