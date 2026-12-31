import { owner63 } from './owner63'
import type { ProfitSku, PulseShop } from './types'
import type { Context } from './types250'

function sample(id: string, changes: number[]): Context {
  const p = { qty: 1, sales: 6000, fee: 0, delivery: 0, ads: 0, other: 0,
    refunds: 0, previous: 0, current: 0 }
  const profitBasis: ProfitSku[] = changes.map((delta, i) => ({
    sku: 'SKU-' + i, unit: 'шт', net: false, pair: [p, { ...p, sales: p.sales + delta }],
  }))
  const shop: PulseShop = { id, label: id, market: 'ozon', count: 1, revision: '1',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], lines: [], suggestions: {}, profitBasis }
  return { shops: [shop], snapshot: null, goal: null, entries: profitBasis.map((item, i) => ({
    shop, row: { item, ready: true, cost: 5000n, before: 1000n, after: 1000n + BigInt(changes[i]) },
    points: [], outcomes: [],
  })) }
}

const a = sample('А', [-550, 125, 75])
const b = sample('Б', [350])
b.shops[0].periods = ['2026-03-01/2026-03-07', '2026-03-08/2026-03-14']
const both = { ...a, shops: [...a.shops, ...b.shops], entries: [...a.entries, ...b.entries] }
const rows = owner63(both)
if (rows.length !== 2 || rows[0].store !== 'А' || rows[0].amount !== -350n ||
    rows[1].store !== 'Б' || rows[1].amount !== 350n || rows.some(r => r.sku || r.status !== 'fact')) {
  throw Error('Нужна одна сверенная строка на магазин без смешения периодов.')
}
if (!['30,00', '26,50', '5,50', '2,00', '3,50', 'не чистая прибыль', ...a.shops[0].periods]
  .every(s => rows[0].detail.includes(s))) throw Error('Не показаны оба вклада и составляющие изменения.')
if (owner63(sample('В', [-200, 200]))[0].amount !== 0n) throw Error('Рост полностью покрыл снижение.')

for (const alter of [
  (ctx: Context) => { ctx.entries.pop() },
  (ctx: Context) => { ctx.entries.push(ctx.entries[0]) },
  (ctx: Context) => { ctx.shops.push(ctx.shops[0]) },
  (ctx: Context) => { ctx.entries[0].row.cost = null },
  (ctx: Context) => { ctx.shops[0].partial = { period: ctx.shops[0].periods[1], rows: [] } },
]) {
  const ctx = sample('Г', [500, -100])
  alter(ctx)
  const held = owner63(ctx)
  if (held.length !== 1 || held[0].status !== 'hold' || held[0].amount !== null || !held[0].action)
    throw Error('При неполной базе или дублях нельзя показывать итог.')
}
