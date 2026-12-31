import { letter } from './letter230'
import type { Live } from './types229'
import type { Doc, Issue } from './types230'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(fn: () => string) {
  try { fn() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const supplier = 'Тест'
const item = { article: '001', unit: 'шт.', qty: 10, price: 105, amount: 1050, row: 7 }
const doc: Doc = { supplier, kind: 'invoice', number: '0012', orderId: 'A', items: [item], total: 1050 }
const note: Doc = { ...doc, kind: 'note', number: '0034', items: [{ ...item, row: 11 }] }
const issue: Issue = { article: '001', row: 7, message: 'Проверьте цену', excess: 120 }
const row: Live = {
  date: '2026-01-02', closed: '2026-01-05', due: null, paid: 0, received: [8], bad: [1],
  order: { name: supplier, shipping: 0, packing: 0, goods: 1050, lines: [{
    supplier, article: '001', unit: 'шт.', product: 'Внутренний код', minimum: 1,
    price: 105, qty: 10, good: 10, goods: 1050, packing: 0, ref: 'Прайс',
  }] },
}

const docs = [doc, note]
const issues = [[issue, issue], [{ ...issue, row: 11 }]]
const draft = letter(row, docs, issues, 205)
check(draft.includes('Счёт № 0012, строка 7') && draft.includes('Накладная № 0034, строка 11'),
  'Потеряны адреса расхождений.')
check(draft.split('Проверьте цену').length === 3, 'Повторена строка документа.')
check(draft.includes('недостача — 2 шт.') && draft.includes('брак среди полученных — 1 шт.'),
  'Брак нельзя повторно учитывать как недостачу.')
check(draft.split('2,05 ₽').length === 2 && !draft.includes('3,15 ₽'), 'Нужен только остаток.')
check(draft === letter({ ...row, paid: 1050 }, docs, issues, 205), 'Оплата не определяет претензию.')
check(!draft.includes('Внутренний код'), 'Раскрыт внутренний код.')
const pending = letter({ ...row, closed: null }, [doc], [[{ ...issue, row: null }]], 0)
check(!pending.includes('строка') && !pending.includes('недостача —'), 'Придуманы строка или недостача.')
check(letter(row, [], [], 0).includes('остатка нет'), 'Повторно заявлено урегулированное требование.')
check(letter(row, [], [], 315).includes('3,15 ₽'), 'Неверная сумма в копейках.')
rejects(() => letter(row, docs, [], 0))
rejects(() => letter(row, [{ ...doc, supplier: 'Другой' }], [[]], 0))
rejects(() => letter({ ...row, bad: [9] }, [], [], 0))
rejects(() => letter({ ...row, closed: null }, [], [], 1))
for (const open of [-1, 1.5, 316, NaN]) rejects(() => letter(row, [], [], open))
