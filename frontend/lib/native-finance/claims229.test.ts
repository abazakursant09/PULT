import { claims } from './claims229'
import type { Live } from './types229'
import type { Line } from './types228'

function line(article: string, qty: number, price: number): Line {
  return { supplier: 'А', article, product: article, unit: 'шт', minimum: 1, ref: article,
    qty, good: qty, price, goods: qty * price, packing: 0 }
}

const open: Live = {
  order: { name: 'А', lines: [line('1', 5, 101), line('2', 4, 203)],
    goods: 1317, packing: 0, shipping: 50 },
  date: '2026-01-01', received: [3, 3], bad: [1, 2],
  paid: 0, due: '2026-01-05', closed: null,
}
const closed = { ...open, closed: '2026-01-06' }

function expect(row: Live, short: number, bad: number, amount: number, pending: number) {
  const actual = claims(row)
  if (actual.short !== short || actual.bad !== bad || actual.amount !== amount ||
      actual.pending !== pending) throw new Error('Ошибка расчёта претензии')
}

expect(open, 0, 3, 507, 3)
expect(closed, 3, 3, 912, 0)
expect({ ...closed, received: [5, 4], bad: [0, 0] }, 0, 0, 0, 0)
expect({ ...open, received: [0, 0], bad: [0, 0] }, 0, 0, 0, 9)
expect({ ...closed, bad: [3, 3] }, 3, 6, 1317, 0)

function rejects(change: Partial<Live>) {
  try {
    claims({ ...closed, ...change })
  } catch (error) {
    if (error instanceof Error && /[А-Яа-я]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ для некорректных данных')
}

rejects({ received: [3] })
rejects({ bad: [1, 2, 0] })
rejects({ received: [6, 3] })
rejects({ bad: [4, 0] })
rejects({ closed: '2026-02-30' })
rejects({ closed: '2025-12-31' })
for (const n of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  rejects({ received: [n, 3] })
  rejects({ bad: [n, 0] })
  rejects({ order: { ...open.order, lines: [line('1', 5, n), line('2', 4, 203)] } })
}
rejects({ order: { ...open.order, lines: [line('1', 5, Number.MAX_SAFE_INTEGER), line('2', 4, 203)] } })
