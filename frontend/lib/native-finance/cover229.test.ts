import { cover } from './cover229'
import type { Line } from './types228'
import type { Live } from './types229'

function equal(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Неверный расчёт покрытия.')
}

function rejects(rows: Live[]): void {
  try {
    cover(rows)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const line: Line = {
  supplier: 'Север', article: '001', product: 'А', unit: 'шт', ref: 'Лист 1',
  minimum: 1, price: 1, qty: 10, good: 6, goods: 10, packing: 0,
}

function live(lines: Line[], received: number[], bad: number[]): Live {
  return {
    order: { name: 'Север', lines, goods: lines.reduce((s, l) => s + l.goods, 0), packing: 0, shipping: 0 },
    date: '2024-02-01', due: '2024-02-29', closed: null, paid: 0, received, bad,
  }
}

const open = live([line, { ...line, unit: 'кг' }, { ...line, product: 'Б', article: '002' }],
                  [4, 0, 10], [1, 0, 10])
const closed = { ...live([line], [5], [2]), closed: '2024-02-20' }
const rows = [open, closed]
const before = JSON.stringify(rows)
equal(cover([]), [])
equal(cover(rows), [
  { product: 'А', unit: 'шт', accepted: 6, transit: 6 },
  { product: 'А', unit: 'кг', accepted: 0, transit: 10 },
  { product: 'Б', unit: 'шт', accepted: 0, transit: 0 },
])
equal(JSON.stringify(rows), before)
for (const bad of [[], [-1], [6], [0.5], [NaN]]) rejects([{ ...closed, bad }])
rejects([{ ...closed, received: [11] }])
rejects([{ ...closed, paid: 0.5 }])
rejects([{ ...closed, closed: '2024-02-30' }])
const max = Number.MAX_SAFE_INTEGER
const large = live([{ ...line, qty: max, goods: max }], [0], [0])
equal(cover([large]), [{ product: 'А', unit: 'шт', accepted: 0, transit: max }])
rejects([large, closed])
