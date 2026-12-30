import { drag70 } from './drag70'
import type { Row70 } from './input70'

const past = { period: '2026-05-01/2026-05-07', qty: 2, sales: 3000n, net: 500n,
  ads: null, forecast: 9000n }
const item: Row70 = { store: 'A', market: 'ozon', sku: '001', period: '2026-05-08/2026-05-14',
  qty: 2, sales: 2000n, cost: 900n, ads: null, net: -200n, previous: 500n, missing: [], past: [past] }
const result = drag70([
  { ...item, sku: '002', missing: ['Комиссия'] },
  { ...item, sku: '003', net: 100n, previous: null },
  item, { ...item, store: 'B', previous: -900n, net: -800n },
  { ...item, sku: '004', net: 500n }, { ...item, sku: '005', net: 600n },
])
const [improving, loss, drop, gap] = result
if (result.length !== 4 || improving.store !== 'B' || improving.amount !== -800n ||
    !improving.detail.includes('+1,00')) throw Error('Растущий, но отрицательный вклад')
if (loss.store !== 'A' || loss.sku !== '001' || loss.amount !== -200n ||
    !loss.detail.includes('−7,00')) throw Error('Падение не прибавляется к убытку')
if (drop.amount !== -400n || drop.sku !== '003' || !drop.title.includes('без убытка'))
  throw Error('Сравнение с фактом, а не прогнозом')
if (gap.amount !== null || gap.status !== 'hold' || !gap.detail.includes('Комиссия'))
  throw Error('Пропуски отдельно')
const [duplicate] = drag70([item, item])
if (duplicate.status !== 'hold' || duplicate.amount !== null) throw Error('Повтор SKU')
if (drag70([{ ...item, previous: null, net: 0n, past: [] }]).length ||
    drag70([{ ...item, previous: null, net: 1n, past: [past, past] }]).length)
  throw Error('Нельзя предполагать падение без однозначной истории')
if (drag70([{ ...item, net: null }])[0].status !== 'hold' ||
    drag70([{ ...item, net: 0n }])[0].amount !== -500n) throw Error('Неизвестный вклад и ноль различаются')
