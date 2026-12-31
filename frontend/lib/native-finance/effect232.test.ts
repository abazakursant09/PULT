import type { Receipt } from './audit230'
import { effect } from './effect232'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown) {
  try { run() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const receipt: Receipt = {
  date: '2025-02-01', closed: '2025-02-04', due: null, paid: 0,
  received: [3, 2], bad: [1, 0],
  order: {
    name: 'Тест', goods: 600, packing: 20, shipping: 50,
    lines: ['01', '02'].map(article => ({
      supplier: 'Тест', article, product: article, price: 100, unit: 'шт.', qty: 3,
      good: 2, goods: 300, packing: 10, minimum: 1, ref: 'Прайс',
    })),
  },
}
const decision = { expected: 670, baseline: 700, qty: [3, 2] }
const row = { ...receipt, decision, recovery: { refund: 100, replaced: [1, 0] } }
const snapshot = JSON.stringify(row)
const results = effect([receipt, { ...row, closed: null }, row])
const item = results[0]
check(results.length === 1 && item.name === 'Тест' && item.date === receipt.date,
  'Нужны только закрытые заказы с прогнозом.')
check(item.actual === 570 && item.expected === 670 && item.difference === -100 && item.saving === 130,
  'Учитывайте доставку, упаковку и только денежный возврат.')
check(JSON.stringify(row) === snapshot, 'Изменён исходный заказ.')

for (const other of [
  { ...row, decision: { ...decision, qty: [2, 3] } },
  { ...row, recovery: { refund: 99, replaced: [1, 0] } },
]) {
  const result = effect([other])[0]
  check(result.actual === null && result.difference === null && result.saving === null,
    'При открытой претензии или несовпадении строк сравнение недоступно.')
}

const full = { ...receipt, received: [3, 3], bad: [0, 0] }
const noBase = effect([{ ...full, decision: { expected: 650, baseline: null, qty: [3, 3] } }])[0]
check(noBase.actual === 670 && noBase.difference === 20 && noBase.saving === null,
  'Отсутствие альтернативы не должно скрывать перерасход.')
const loss = effect([{ ...row, decision: { ...decision, baseline: 500 } }])[0]
check(loss.saving === -70, 'Отрицательная экономия потеряна.')
for (const change of [{ qty: [3] }, { qty: [3, 1.5] }, { expected: -1 }, { baseline: Infinity }]) {
  rejects(() => effect([{ ...row, decision: { ...decision, ...change } }]))
}
rejects(() => effect([{ ...row, order: { ...row.order, shipping: Number.MAX_SAFE_INTEGER } }]))
