import type { Econ82 } from './economy82'
import { ratio85, roi85 } from './roi85'

if (ratio85(1n, 3n) !== '33,33%' || ratio85(2n, 3n) !== '66,67%' ||
    ratio85(-1n, 32n) !== '−3,13%' || ratio85(0n, 1n) !== '0,00%' ||
    ratio85(10n ** 30n, 2n * 10n ** 30n) !== '50,00%' || ratio85(1n, 0n).includes('%'))
  throw Error('Доходность: округление до сотых процента без потери точности')

const a: Econ82 = { sku: '001', period: '2026-03-01/2026-03-31', barcode: '001', pack: 1, name: null,
  qty: 10, sales: 10000, net: 6000, ads: null, logistics: null, refunds: null, stock: 3, refs: ['Март'],
  missing: [], unit: 500, extra: 0, cogs: 5000, profit: 1000, commission: 1000, storage: null, other: null, reason: '' }
const b = { ...a, period: '2026-04-01/2026-04-30', refs: ['Апрель'] }
const rows = roi85([a, b, { ...a, sku: 'Старый' }], 'М1')
const [card] = rows
if (rows.length !== 1 || card.status !== 'model' || card.store !== 'М1' || card.sku !== '001' ||
    card.amount !== null || !['6 шт.', '30,00 ₽', '6,00 ₽', '0,20 ₽', '20,00%', 'не чистая прибыль',
      ' Источник: Март; Апрель'].every(s => card.detail.includes(s))) throw Error('Консервативная партия и вклад')
for (const items of [[b], [a, b, b], [a, { ...b, stock: null }], [a, { ...b, reason: 'Нет сверки' }]]) {
  const [held] = roi85(items, 'М1')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Неполный расчёт')
}
