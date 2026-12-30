import { settle } from './settle230'
import type { Live } from './types229'
import type { Recovery } from './types230'

const row: Live = {
  date: '2026-01-01', due: null, closed: '2026-01-03', paid: 0,
  received: [3, 2], bad: [1, 0],
  order: {
    name: 'Тест', goods: 1505, packing: 0, shipping: 99,
    lines: [
      { supplier: 'Тест', article: 'A', unit: 'шт', product: 'А', minimum: 1,
        ref: '1', qty: 5, good: 5, price: 101, goods: 505, packing: 0 },
      { supplier: 'Тест', article: 'B', unit: 'шт', product: 'Б', minimum: 1,
        ref: '2', qty: 2, good: 2, price: 500, goods: 1000, packing: 0 },
    ],
  },
}

const partial = settle(row, { refund: 50, replaced: [2, 0] })
if (partial.claim !== 303 || partial.credit !== 252 || partial.open !== 51) {
  throw new Error('Неверный остаток после возврата и замены')
}
const full = settle(row, { refund: 0, replaced: [3, 0] })
if (full.credit !== 303 || full.open !== 0) throw new Error('Замена не закрыла претензию')

const pending = { ...row, closed: null }
const defects = settle(pending, { refund: 0, replaced: [1, 0] })
if (defects.claim !== 101 || defects.open !== 0) throw new Error('Включено ожидаемое поступление')

function reject(input: Live, recovery: Recovery): void {
  try {
    settle(input, recovery)
  } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка проверки возмещения')
}

reject(pending, { refund: 0, replaced: [2, 0] })
reject(row, { refund: 102, replaced: [2, 0] })
reject(row, { refund: 304, replaced: [0, 0] })
reject(row, { refund: 0, replaced: [0] })
reject({ ...row, bad: [4, 0] }, { refund: 0, replaced: [0, 0] })
for (const invalid of [-1, 0.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
  reject(row, { refund: invalid, replaced: [0, 0] })
  reject(row, { refund: 0, replaced: [invalid, 0] })
}

// A cheap replacement still cannot be assigned to an undamaged line.
reject({ ...row, bad: [0, 1], received: [5, 2] }, { refund: 0, replaced: [1, 0] })
