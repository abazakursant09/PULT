import { adjust69 } from './adjust69'
import type { Item68, Saved68 } from './input68'

const plan: Saved68 = { store: 'A', sku: '001', period: '2024-02-27/2024-02-29',
  units: 2, cost: 1000n, spend: 2000n, gain: 501n }
const item: Item68 = { store: 'A', sku: '001', period: '2024-03-01/2024-03-03',
  market: 'ozon', qty: 2, cost: 1000n, net: 400n, previous: 500n, sales: 3000n,
  group: null, ads: null, stock: null, incoming: null, days: null, missing: [] }
const low = adjust69([item], [plan, { ...plan }])
if (low.rows.length !== 1 || low.rows[0].status !== 'model' || low.rows[0].amount !== 400n ||
    low.adjusted[0].net !== 400n || !low.rows[0].detail.includes('−1,01') ||
    !low.rows[0].detail.includes('мин(0, ошибка)')) throw Error('Недобор не вычитается из факта повторно')

const high = { ...item, net: 900n }
const result = adjust69([{ ...high, store: 'B' }, high, { ...high, period: plan.period }], [plan])
if (result.rows.length !== 1 || result.rows[0].store !== 'A' || result.rows[0].sku !== item.sku ||
    result.adjusted[0].net !== 900n || result.adjusted[1].net !== 501n || result.adjusted[2].net !== 900n ||
    high.net !== 900n || result.adjusted[1].previous !== 500n) throw Error('Отдельная копия только для сверенного окна')
for (const net of [0n, -100n, 501n]) {
  if (adjust69([{ ...item, net }], [plan]).adjusted[0].net !== net) throw Error('Знак и ноль факта')
}
for (const test of [adjust69([high], []), adjust69([high, high], [plan]),
  adjust69([high], [plan, { ...plan, gain: 502n }]), adjust69([high], [{ ...plan, spend: 1n }]),
  adjust69([{ ...high, missing: ['Комиссия'] }], [plan]), adjust69([{ ...high, qty: 3 }], [plan])]) {
  if (test.rows.length || test.adjusted.some(row => row.net !== 900n)) throw Error('Без сверки нет поправки')
}
