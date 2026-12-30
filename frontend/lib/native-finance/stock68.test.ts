import type { Item68 } from './input68'
import { cap68, stock68 } from './stock68'

const item: Item68 = { store: 'S', sku: '001', market: 'ozon', group: null, period: '2026-08',
  qty: 10, stock: 4, incoming: 3, days: 31, sales: 5000n, net: 900n, cost: 101n,
  previous: null, ads: null, missing: [] }

if (cap68(item) !== 3 || cap68({ ...item, stock: 0, incoming: 0 }) !== 10) {
  throw Error('Лимит должен учитывать склад и поставки, не превышая выкупы')
}
const full = { ...item, incoming: 6 }
const over = { ...item, incoming: 8 }
const [covered, risk] = stock68([full, over])
if (cap68(full) !== 0 || cap68(over) !== 0 || covered.status === 'check') throw Error('Граница запаса')
if (risk.store !== 'S' || risk.sku !== '001' || risk.status !== 'check' ||
    risk.amount !== 202n || !risk.detail.includes('2,02')) throw Error('Стоимость только сверх выкупов')
if (stock68([{ ...over, cost: null }])[0].amount !== null) throw Error('Неизвестная себестоимость')
if (cap68({ ...item, qty: 0 }) !== 0 || cap68({ ...item, days: null, net: null }) !== 3) {
  throw Error('Лимит в штуках не зависит от прибыли и срока')
}
for (const field of ['qty', 'stock', 'incoming'] as const) {
  for (const bad of [null, -1, 0.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
    const row = { ...item, [field]: bad }
    const [held] = stock68([row])
    if (cap68(row) !== null || held.status !== 'hold' || held.amount !== null) {
      throw Error('Нельзя подменять неизвестное количество нулём')
    }
  }
}
const max = Number.MAX_SAFE_INTEGER
const [large] = stock68([{ ...over, qty: 1, stock: max, incoming: max }])
if (large.amount !== (2n * BigInt(max) - 1n) * 101n) throw Error('Точность больших остатков')
if (stock68([]).length) throw Error('Пустой список')
