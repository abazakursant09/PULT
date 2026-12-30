import { allocate78, fund78 } from './fund78'
import type { Item78, Offer78 } from './plan78'

const offer: Offer78 = { supplier: 'А', cost: 600, capacity: 1, production: 2, transit: 1,
  acceptance: 1, delay: 0, refs: ['Предложение'] }
const a: Item78 = { sku: '001', asOf: '2026-05-01', sales: 30, days: 30, stock: 26,
  incoming: 2, safety: 1, net: 1300, target: 500, offers: [offer], refs: ['Остатки'] }
const b = { ...a, sku: '002', net: 1000, offers: [{ ...offer, cost: 500, capacity: 8 }] }
const picks = allocate78([a, b], 1000)
const [best] = picks
if (picks.length !== 1 || best.sku !== '002' || best.qty !== 2 ||
    best.cost !== 1000 || best.profit !== 1000 || !best.order || !best.arrival)
  throw Error('Две единицы по 500 выгоднее одной за 600')

const multi = { ...a, offers: [
  { ...offer, supplier: 'Поздно', cost: 1, delay: 30 },
  { ...offer, supplier: 'Дорого', cost: 801 },
  { ...offer, supplier: 'Б', cost: 800, capacity: 3 }, offer,
] }
const split = allocate78([multi], 5000)
if (split.length !== 2 || split[0].supplier !== 'А' || split[1].supplier !== 'Б' ||
    split[1].qty !== 1 || split[1].profit !== 500 || multi.offers[0].supplier !== 'Поздно')
  throw Error('Срок, порог, лимит двух единиц и неизменность входа')
for (const item of [{ ...a, target: 701 }, { ...a, net: 600, target: 0 }, { ...a, sales: 0 },
  { ...a, stock: 30 }, { ...a, offers: [{ ...offer, delay: 30 }] }]) {
  if (allocate78([item], 5000).length) throw Error('Недопустимая закупка')
}
if (allocate78([a], 599).length || allocate78([a], 0).length) throw Error('Превышен бюджет')
const [summary, line] = fund78([a, b], 1000, picks, 'shop')
if (summary.amount !== 1000n || summary.store !== 'shop' || summary.status !== 'model' ||
    line.amount !== 1000n || line.sku !== '002' || !line.detail.endsWith(' Источник: Остатки; Предложение'))
  throw Error('Прибыль и источники плана')
if (fund78([a, b], 999, picks, 'shop')[0].status !== 'hold') throw Error('Изменился бюджет')

// Сравнение с перебором всех допустимых количеств для двух SKU.
for (const budget of [0, 500, 600, 999, 1000, 1100, 1599, 1600]) {
  const plan = allocate78([a, b], budget)
  let max = 0
  for (let x = 0; x <= 1; x++) for (let y = 0; y <= 2; y++)
    if (600 * x + 500 * y <= budget) max = Math.max(max, 700 * x + 500 * y)
  if (plan.reduce((s, p) => s + p.profit, 0) !== max ||
      plan.reduce((s, p) => s + p.cost, 0) > budget) throw Error('Оптимум при бюджете ' + budget)
}
