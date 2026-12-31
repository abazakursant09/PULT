import type { Receipt } from './audit230'
import { cycles } from './cycles232'

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка проверки истории закупок.')
}

function rejects(run: () => unknown): void {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ в объединении журналов.')
}

function storage(data: Record<string, unknown>) {
  const keys = Object.keys(data)
  return {
    length: keys.length,
    key: (i: number) => keys[i] ?? null,
    getItem(key: string) {
      if (data[key] === false) throw new Error('Forbidden read')
      return JSON.stringify(data[key])
    },
  }
}

const row: Receipt = {
  order: {
    name: 'Север', goods: 100, packing: 0, shipping: 0,
    lines: [{ supplier: 'Север', article: '01', product: 'А', unit: 'шт', qty: 1, good: 1,
      minimum: 1, price: 100, goods: 100, packing: 0, ref: 'Лист 1' }],
  },
  date: '2024-01-01', closed: '2024-01-03', due: null, paid: 100,
  received: [1], bad: [0], reference: '001',
}
const plain = { ...row, reference: undefined }
const archive = storage({
  'orders228:ab:old': false,
  'orders228:b:old': false,
  'orders228:a:now': false,
  ['orders228:a:old:' + 'A'.repeat(64)]: false,
  'orders228:a:copy': [row],
  'orders228:a:open': [{ ...row, closed: null }],
  'orders228:a:draft': [{ order: row.order, date: row.date, received: [0] }],
  'orders228:a:one': [plain],
  'orders228:a:two': [plain],
})
const result = cycles(archive, 'a', 'now', [row])
check(result.count === 3 && result.rows.length === 3 && result.rows[0] === row)
check(cycles(storage({}), 'a', 'now', []).count === 0)

for (const change of [{ date: '2024-01-02' }, { paid: 50 }, { received: [2] }]) {
  rejects(() => cycles(storage({ 'orders228:a:old': [{ ...row, ...change }] }), 'a', 'now', [row]))
}
rejects(() => cycles(storage({ 'orders228:a:old': {} }), 'a', 'now', []))

function documented(reference: string): Receipt {
  return { ...row, reference, documents: [{
    kind: 'invoice', number: '77', supplier: 'Север', orderId: reference, total: 100,
    items: [{ article: '01', unit: 'шт', qty: 1, price: 100, amount: 100, row: 3 }],
  }] }
}
const previous = storage({ 'orders228:a:old': [documented('002')] })
check(cycles(previous, 'a', 'now', [row]).count === 2)
rejects(() => cycles(previous, 'a', 'now', [documented('001')]))
