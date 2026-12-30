import { net64 } from './net64'
import type { Context, Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
function sample(id: string): Entry {
  const p = { qty: 1, sales: 10000, refunds: 0, current: 0, previous: 0,
    fee: 500, delivery: 500, ads: 0, other: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [p, p] }
  const shop: PulseShop = { id, market: 'ozon', label: id, revision: 'v', periods,
    lines: [], count: 1, suggestions: {}, profitBasis: [item] }
  return { shop, points: [], outcomes: [], row: { item, ready: true, cost: 2000n, before: 7000n, after: 7000n } }
}
const a = sample('A'), b = sample('B')
const snapshot = { stamp: 'test', period: periods[1], net: 11000, missing: [], safe: null, gap: null }
const ctx: Context = { shops: [a.shop, b.shop], entries: [a, b], goal: null, snapshot }
const facts = net64(ctx)
if (facts.length !== 1 || facts[0].store || facts[0].status !== 'fact' || facts[0].amount !== 11000n ||
    !facts[0].detail.includes('30,00 ₽')) throw new Error('Расходы собственника вычитаются один раз')
for (const net of [0, -200]) {
  const [one] = net64({ ...ctx, shops: [a.shop], entries: [a], snapshot: { ...snapshot, net } })
  if (one.store !== 'A' || one.amount !== BigInt(net)) throw new Error('Подтверждённый ноль или убыток')
}
function blocked(change: Partial<Context>) {
  const rows = net64({ ...ctx, ...change })
  if (rows.length !== 1 || rows[0].status !== 'hold' || rows[0].amount !== null || rows[0].detail.includes('₽'))
    throw new Error('Нельзя показывать неподтверждённую сумму')
  return rows[0]
}
blocked({ entries: [] })
blocked({ entries: [a] })
blocked({ entries: [a, a, b] })
blocked({ entries: [a, { ...b, row: { ...b.row, after: 7001n } }] })
blocked({ snapshot: null })
blocked({ snapshot: { ...snapshot, period: periods[0] } })
blocked({ snapshot: { ...snapshot, net: 14001 } })
const tax = blocked({ snapshot: { ...snapshot, missing: ['Неизвестен налог.'] } })
if (!tax.detail.includes('налог')) throw new Error('Нужно назвать пробел')
b.shop.lines = [{ key: 'delivery', title: 'Доставка', before: 500, after: 501,
  ref: 'Строка 2', times: 1, basis: [], points: [] }]
blocked({})
