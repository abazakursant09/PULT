import { change346 } from './change346'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry } from './types250'

function sample(id: string, deltas: number[]): Context {
  const p = { qty: 1, sales: 5000, fee: 0, delivery: 0, ads: 0, other: 0,
    refunds: 0, previous: 0, current: 0 }
  const profitBasis: ProfitSku[] = deltas.map((delta, i) => ({
    sku: '00' + i, unit: 'шт', net: false, pair: [p, { ...p, sales: p.sales + delta }],
  }))
  const shop: PulseShop = { id, label: id, market: 'ozon', count: 1, revision: '1',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], lines: [], suggestions: {}, profitBasis }
  const entries: Entry[] = profitBasis.map((item, i) => ({
    shop, row: { item, ready: true, cost: 5000n, before: 0n, after: BigInt(deltas[i]) },
    points: [], outcomes: [],
  }))
  return { shops: [shop], entries, goal: null, snapshot: null }
}

const first = sample('А', [100, -450, 150, 0])
const second = sample('Б', [-50, 300])
second.shops[0].periods = ['2026-03-01/2026-03-07', '2026-03-08/2026-03-14']
const both = { ...first, shops: [...first.shops, ...second.shops], entries: [...first.entries, ...second.entries] }
const cards = change346(both)
if (cards.some(c => c.group !== 'Разбор' || !c.store || !c.action || c.status !== 'fact')) {
  throw Error('Ожидались подтверждённые строки по магазину.')
}
for (const [store, net, covered] of [['А', -200n, 250n], ['Б', 250n, 50n]] as const) {
  const local = cards.filter(c => c.store === store)
  if (local.find(c => c.title.startsWith('Чистое'))?.amount !== net ||
      local.find(c => c.title.startsWith('Покрытие'))?.amount !== covered ||
      local.filter(c => c.sku).reduce((sum, c) => sum + c.amount!, 0n) !== net) {
    throw Error('Проверьте взаимное покрытие и сверку внутри одного магазина.')
  }
}
const items = cards.filter(c => c.store === 'А' && c.sku)
if (items.length !== 3 || items[0].sku !== '001' || items[0].amount !== -450n ||
    items[1].sku !== '002' || items[1].amount !== 150n) throw Error('Неверный вклад отдельных SKU.')
if (change346(sample('В', [0, 0])).length !== 1 ||
    change346(sample('В', [-10])).find(c => c.title.startsWith('Покрытие'))?.amount !== 0n ||
    change346(sample('В', [-10, 10]))[0].amount !== 0n) throw Error('Проверьте нулевые итоги.')

for (const alter of [
  (ctx: Context) => { ctx.entries.pop() },
  (ctx: Context) => { ctx.entries.push(ctx.entries[0]) },
  (ctx: Context) => { ctx.shops.push(ctx.shops[0]) },
  (ctx: Context) => { ctx.entries[0].row.ready = false },
  (ctx: Context) => { ctx.entries[0].row.cost = null },
  (ctx: Context) => { ctx.entries[0].row.item.direct = true },
  (ctx: Context) => { ctx.entries[0].row.item = { ...ctx.entries[0].row.item } },
  (ctx: Context) => { ctx.shops[0].partial = { period: ctx.shops[0].periods[1], rows: [] } },
]) {
  const ctx = sample('Г', [100, -50])
  alter(ctx)
  const held = change346(ctx)
  if (held.length !== 1 || held[0].status !== 'hold' || held[0].amount !== null) {
    throw Error('Неполный или неоднозначный состав SKU не даёт итога.')
  }
}
