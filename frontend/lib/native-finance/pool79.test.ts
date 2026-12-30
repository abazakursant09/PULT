import { pool79, share79 } from './pool79'
import type { Decision79, Plan79 } from './business79'

const a: Decision79 = { store: 'А', market: 'Озон', sku: '001', product: 'X', stock: 1, cost: 500,
  net: 600, capacity: 10, pay: '2026-05-01', history: [], season: 0, pastPlan: 0, pastActual: 0,
  pastProfit: 0, expectedProfit: 0, idle: 0, exits: [], refs: ['Остатки'], forecast: 6, shared: 9, buy: 3 }
const b = { ...a, store: 'Б', market: 'Яндекс Маркет', net: 550, cost: 250, forecast: 4, buy: 0, refs: ['План'] }
const c = { ...b, sku: '002', product: 'Y', net: 251 }
const rows = [a, b, c]
const plan: Plan79 = { budget: 2000, opening: 0, reserve: 0, flows: [], pool: { X: 5, Y: 7 }, lanes: rows }
const split = share79(plan, rows)
if (split.map(r => r.shared).join() !== '2,3,3' || split[0].buy !== 3 || split[0] === a ||
    a.shared !== 9 || plan.pool.X !== 5 || share79(plan, split)[0].shared !== 2)
  throw Error('По вкладу, с учётом местного запаса, без повторного распределения и изменения входа')
const [summary, first, second] = pool79(plan, split)
if (summary.store !== 'А' || summary.amount !== 1103n || !summary.detail.includes('Осталось на складе: 4 шт.') ||
    !summary.detail.endsWith(' Источник: Остатки; План') || first.amount !== 200n ||
    second.amount !== 900n || second.store !== 'Б' || !first.detail.includes('не покрыто: 0 шт.'))
  throw Error('Вклад только общего склада, без двойного учёта закупки')
for (const change of [{ net: 500 }, { net: 499 }, { stock: 10 }, { product: 'Z' }]) {
  if (share79(plan, [{ ...a, ...change }])[0].shared) throw Error('Нет положительного вклада, спроса или запаса')
}
if (pool79(plan, [{ ...split[0], shared: 3 }, split[1]])[0].status !== 'hold')
  throw Error('Общий запас нельзя расходовать дважды')
const large = { ...b, net: Number.MAX_SAFE_INTEGER }
if (pool79(plan, share79(plan, [large]))[0].amount !== (BigInt(large.net) - 250n) * 3n)
  throw Error('Точный вклад в копейках')
