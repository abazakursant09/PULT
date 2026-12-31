import { funds } from './funds229'
import type { Order } from './types228'
import type { Live } from './types229'

function sample(name: string): Live {
  const order: Order = {
    name, goods: 1000, packing: 30, shipping: 90,
    lines: [{ supplier: name, article: '001', unit: 'шт', product: 'Чай', ref: 'Прайс 1',
      price: 200, minimum: 1, qty: 5, good: 4, goods: 1000, packing: 30 }],
  }
  return { order, date: '2024-02-20', received: [3], bad: [1], paid: 400,
    due: '2024-02-29', closed: null }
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

const empty = funds([], 500)
if (empty.free !== 500 || empty.over || empty.committed || empty.paid || empty.due) {
  throw new Error('Пустой журнал не должен резервировать деньги.')
}
const first = sample('А')
const second = { ...sample('Б'), received: [5], bad: [5], paid: 1120, due: null, closed: '2024-03-01' }
const rows = [first, second]
const before = JSON.stringify(rows)
const result = funds(rows, 2000)
if (result.committed !== 2240 || result.paid !== 1520 || result.due !== 720 ||
    result.free !== 0 || result.over !== 240 || JSON.stringify(rows) !== before) {
  throw new Error('Проверьте полный резерв, аванс и превышение бюджета.')
}
if (funds(rows, 2500).free !== 260 || funds(rows, 2240).over !== 0 || funds([second], 0).due !== 0) {
  throw new Error('Неверно посчитан остаток бюджета или долг.')
}
for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  rejects(() => funds([], value))
  rejects(() => funds([{ ...first, paid: value }], 0))
}
rejects(() => funds([{ ...first, paid: 1121 }], 0))
rejects(() => funds([{ ...first, bad: [4] }], 0))
rejects(() => funds([{ ...first, bad: [] }], 0))
rejects(() => funds([{ ...first, due: '2024-02-30' }], 0))
rejects(() => funds([{ ...first, closed: '2024-02-19' }], 0))
rejects(() => funds([first, first], 0))
const large = sample('В')
large.order.shipping = Number.MAX_SAFE_INTEGER - 1030
rejects(() => funds([large, first], 0))
