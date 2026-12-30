import { calendar78 } from './calendar78'
import type { Item78, Pick78 } from './plan78'

const item: Item78 = { sku: '01', asOf: '2028-02-27', sales: 10, days: 7, stock: 1, incoming: 0,
  safety: 1, net: 200, target: 50, refs: ['Спрос'], offers: [
    { supplier: 'А', cost: 125, capacity: 3, production: 1, transit: 1, acceptance: 1, delay: 1, refs: ['Цена'] },
  ] }
const first: Pick78 = { sku: '01', supplier: 'А', qty: 2, cost: 250, profit: 150,
  order: '2028-02-27', arrival: '2028-03-02', refs: ['План', 'Цена'] }
const last = { ...first, sku: '02', order: '2028-03-01', arrival: '2028-03-05' }
const items = [item, { ...item, sku: '02' }, { ...item, sku: '03' }]
const picks = [last, first]
const rows = calendar78(items, 501, picks, 'М')
if (rows.length !== 2 || rows[0].sku !== '01' || rows[1].sku !== '02' || picks[0] !== last ||
    rows.some(r => r.amount !== 250n || r.store !== 'М' || r.status !== 'model') ||
    !rows[0].title.includes(first.order) || !rows[1].detail.includes('0,01 ₽') ||
    ![first.arrival, '2,50 ₽', '1,50 ₽', '2,51 ₽', ' Источник: План; Цена; Спрос'].every(v => rows[0].detail.includes(v)))
  throw Error('Порядок дат, поступление, прибыль и остаток без прибавления будущей выручки.')
const [empty] = calendar78(items, 501, [], 'М')
if (empty.amount !== null || empty.title !== 'Без заказа' || !empty.detail.includes('5,01 ₽'))
  throw Error('Не добавляйте заказы без распределения.')
for (const bad of [[first, first], [first, { ...last, sku: '01' }], [first, { ...last, profit: 151 }],
  [{ ...first, cost: 125 }], [{ ...first, arrival: '2028-03-01' }], [{ ...first, supplier: 'Б' }]]) {
  const held = calendar78(items, 501, bad, 'М')
  if (held.length !== 1 || held[0].status !== 'hold' || held[0].amount !== null)
    throw Error('Нельзя показывать частичный календарь при расхождении.')
}
if (calendar78(items, 499, picks, 'М')[0].status !== 'hold' ||
    !calendar78(items, 500, picks, 'М')[1].detail.includes('0,00 ₽')) throw Error('Граница бюджета.')
