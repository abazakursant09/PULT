import type { Input67 } from './input67'
import { price67 } from './price67'

const row: Input67 = { store: 'S', sku: '001', period: '2026-08', net: 2000n,
  sales: 10000n, qty: 100, cost: 60n, ads: 500n, previous: null, missing: [] }
const [test, loss] = price67([row, { ...row, store: 'B', net: -1000n }])
// 45 × 89 − 2000 = 2005; при 88 выкупах вклад уже ниже 2000.
if (test.store !== 'S' || test.sku !== '001' || test.status !== 'model' || test.amount !== 105n ||
    !test.detail.includes('25,00') || !test.detail.includes('89 шт.') ||
    !test.detail.includes('11 шт. (11,00%)')) throw Error('Порог сохранения вклада')
if (loss.store !== 'B' || loss.amount !== 110n || !loss.detail.includes('80 шт.') ||
    !loss.detail.includes('в ноль — от 100 шт.')) throw Error('Нельзя путать сохранение убытка с выходом в ноль')

const [rounded] = price67([{ ...row, qty: 3, sales: 1001n, cost: 200n, net: 0n, ads: null }])
if (rounded.amount !== 351n || !rounded.detail.includes('3 шт.')) throw Error('Округлять только конечную цену')
const [large] = price67([{ ...row, net: -(10n ** 22n), sales: 1000n, qty: 1 }])
if (large.amount !== 10n ** 22n + 1000n) throw Error('Точность копеек')
for (const patch of [{ net: null }, { cost: null }, { sales: null }, { qty: null }, { qty: 0 },
  { qty: 1.5 }, { cost: -1n }, { net: 4001n }, { missing: ['Возвраты'] }]) {
  const [held] = price67([{ ...row, ...patch }])
  if (held.status !== 'hold' || held.amount !== null || !held.action) throw Error('Неполные данные')
}
if (price67([]).length) throw Error('Нет товаров')
