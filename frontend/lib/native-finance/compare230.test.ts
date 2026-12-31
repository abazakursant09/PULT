import { compare } from './compare230'
import type { Line, Order } from './types228'
import type { Doc, Item } from './types230'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function line(article: string, qty: number, price: number): Line {
  return { supplier: 'Тест', article, product: article, unit: 'шт', price, minimum: 1,
    ref: article, qty, good: qty, goods: qty * price, packing: 0 }
}
const order: Order = {
  name: 'Тест', lines: [line('01', 3, 100), line('02', 2, 50)], goods: 400, packing: 0, shipping: 0,
}
function item(article: string, qty: number, price: number, row: number): Item {
  return { article, unit: 'шт', qty, price, amount: qty * price, row }
}
const a = item('01', 3, 100, 2)
const b = item('02', 2, 50, 3)
function note(...items: Item[]): Doc {
  return { supplier: 'Тест', orderId: '001', number: '7', kind: 'note', items,
    total: items.reduce((sum, i) => sum + i.amount, 0) }
}
function run(doc: Doc) {
  return compare(order, doc, '001')
}

const full = run(note(b, a))
check(!full.issues.length && full.quantities?.join() === '3,2', 'Порядок строк заказа')
check(run({ ...note(a, b), kind: 'invoice' }).quantities === null, 'Счёт не подтверждает приёмку')
const partial = run(note(item('02', 1, 50, 8)))
check(partial.quantities?.join() === '0,1' && partial.excess === 0, 'Частичная приёмка')
check(partial.issues.length === 2 && partial.issues.some(i => i.row === null && i.article === '01')
  && partial.issues.some(i => i.row === 8), 'Отсутствующая позиция и недопоставка')

const higher = run(note(item('01', 5, 120, 4), b))
check(higher.quantities === null && higher.issues.length === 2 && higher.excess === 300,
  'Две лишние единицы и разница цены только на три заказанные')
check(higher.issues.reduce((sum, i) => sum + i.excess, 0) === 300, 'Без двойного счёта')
const lower = run(note(a, item('02', 2, 40, 5)))
check(lower.excess === 0 && lower.quantities === null && lower.issues.length === 1, 'Сниженная цена')

for (const extra of [{ ...a, unit: 'уп' }, { ...a, article: '1' }]) {
  const result = run(note(extra, b))
  check(result.excess === 300 && result.quantities === null && result.issues.length === 2,
    'Точное совпадение артикула и единицы')
}
const duplicate = run(note(a, b, { ...a, row: 6 }))
check(duplicate.quantities === null && duplicate.excess === 300 &&
  duplicate.issues.some(i => i.row === 6 && i.message.includes('Повтор')), 'Дубликат')
const split = run(note(item('01', 1, 100, 2), item('01', 2, 100, 4), b))
check(split.quantities === null && split.excess === 0, 'Повтор без переплаты')

function rejects(doc: Doc) {
  try {
    run(doc)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-я]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ')
}
rejects({ ...note(a), supplier: 'Тест ' })
rejects({ ...note(a), orderId: '1' })
rejects(note({ ...a, amount: 301 }))
rejects(note(item('01', 1.5, 100, 2)))
rejects(note(item('01', 2, Number.MAX_SAFE_INTEGER, 2)))
