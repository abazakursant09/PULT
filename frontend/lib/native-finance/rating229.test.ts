import { rating } from './rating229'
import type { Live } from './types229'

function sample(name: string, date: string, price: number, qty = 1, unit = 'шт'): Live {
  const goods = price * qty
  const line = { supplier: name, article: '001', unit, product: 'Товар', price, qty,
    minimum: 1, ref: 'Тест', good: qty, goods, packing: 2 }
  return { order: { name, goods, packing: 2, shipping: 3, lines: [line] },
    date, due: date, closed: date, paid: 0, received: [qty], bad: [0] }
}

const first = sample('А', '2026-01-01', 100, 8)
first.received = [7]
first.bad = [1]
const last = sample('А', '2026-01-03', 120, 2)
last.due = null
const open = { ...sample('А', '2026-01-04', 999), closed: null }
const [a] = rating([last, open, first])
if (a.orders !== 2 || a.quality !== 80 || a.amount !== 1050 ||
    a.onTime !== 1 || a.dated !== 1 || a.priceIndex !== 120) {
  throw new Error('Неверная оценка закрытых заказов')
}
if (rating([open]).length) throw new Error('Незакрытый заказ попал в рейтинг')

const box = sample('А', '2026-01-02', 2000, 1, 'коробка')
if (rating([first, box])[0].priceIndex !== null ||
    rating([first, last, box])[0].priceIndex !== 120 ||
    rating([first, sample('А', first.date, 101), last])[0].priceIndex !== null) {
  throw new Error('Индекс включает несопоставимые цены')
}

const late = sample('Б', first.date, 10)
late.closed = '2026-01-02'
const timely = sample('В', first.date, 10)
const undated = { ...sample('Г', first.date, 10), due: null }
if (rating([first, undated, late, timely]).map(r => r.name).join() !== 'В,Б,Г,А') {
  throw new Error('Неверный приоритет качества и соблюдения сроков')
}

for (const rows of [
  [{ ...first, bad: [8] }],
  [{ ...first, due: '2026-02-30' }],
  [sample('А', first.date, Number.MAX_SAFE_INTEGER - 5), last],
]) {
  let rejected = false
  try { rating(rows) } catch (error) {
    rejected = error instanceof Error && /[а-я]/i.test(error.message)
  }
  if (!rejected) throw new Error('Ожидалась ошибка проверки данных')
}
