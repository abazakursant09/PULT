import { drivers406 } from './drivers406'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry } from './types250'

function sample(id: string, changes: number[]): Context {
  const p = { qty: 1, sales: 10000, fee: 100, delivery: 1000, ads: 200,
    other: 0, refunds: 0, previous: 0, current: 0 }
  const profitBasis: ProfitSku[] = changes.map((delta, i) => ({
    sku: '00' + i, unit: 'шт', net: false,
    pair: [p, { ...p, delivery: p.delivery + delta }],
  }))
  const shop: PulseShop = { id, label: id, market: 'ozon', profitBasis, count: 2,
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], revision: 'test',
    suggestions: {}, lines: [] }
  const entries: Entry[] = profitBasis.map((item, i) => ({
    shop, points: [], outcomes: [],
    row: { item, ready: true, cost: 5000n, before: 3700n, after: BigInt(3700 - changes[i]) },
  }))
  return { shops: [shop], entries, goal: null, snapshot: null }
}

const a = sample('А', [100, 700, -500, 50, 200])
const b = sample('Б', [150, -300])
a.entries[0].row.item.pair[1].ads += 600
a.entries[0].row.after -= 600n
a.shops[0].lines.push({ key: 'delivery', title: 'Логистика', before: 5000, after: 5550,
  ref: 'Лист 1, строка 9', times: 1, points: [], basis: ['matched', 7] })
const rows = drivers406({ ...a, shops: [...a.shops, ...b.shops], entries: [...b.entries, ...a.entries] })
const local = rows.filter(r => r.store === 'А')
if (local.length !== 2 || local[0].amount !== 600n || !local[0].title.includes('Реклама') ||
    local[1].amount !== 550n || !local[1].action.includes('001')) throw Error('Рейтинг по чистому росту.')
for (const text of ['001: +7,00', '004: +2,00', '000: +1,00', '+0,50', '5,00', 'Лист 1, строка 9']) {
  if (!local[1].detail.includes(text)) throw Error('Пропущена часть сверки: ' + text)
}
const other = rows.filter(r => r.store === 'Б')
if (other.length !== 1 || other[0].amount !== -150n || !other[0].detail.includes('покрыто 1,50')) {
  throw Error('Компенсация ограничена ростом внутри магазина.')
}
if (drivers406(sample('В', [100, -100]))[0].amount !== 0n) throw Error('Полная компенсация.')
if (drivers406(sample('В', [0, -100]))[0].amount !== null) throw Error('Нет растущих SKU.')

for (const change of [
  (ctx: Context) => { ctx.entries.pop() },
  (ctx: Context) => { ctx.entries.push(ctx.entries[0]) },
  (ctx: Context) => { ctx.shops.push(ctx.shops[0]) },
  (ctx: Context) => { ctx.entries[0].row.ready = false },
  (ctx: Context) => { ctx.entries[0].row.item.direct = true },
  (ctx: Context) => { ctx.entries[0].row.cost = null },
  (ctx: Context) => { ctx.shops[0].partial = { period: ctx.shops[0].periods[1], rows: [] } },
  (ctx: Context) => { ctx.shops[0].lines = a.shops[0].lines },
]) {
  const ctx = sample('Г', [400, -100])
  change(ctx)
  const held = drivers406(ctx)
  if (!held.length || held.some(r => r.status !== 'hold' || r.amount !== null || !r.action)) {
    throw Error('Непроверенные суммы не должны попадать в рейтинг.')
  }
}
