import { ads476 } from './ads476'
import { price471 } from './price471'
import { buy479 } from './buy479'
import type { Context, Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

function sample(id: string): Entry {
  const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
  const p = { qty: 10, sales: 2000, fee: 100, delivery: 50, ads: 50, other: 0,
    current: 0, previous: 0, refunds: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [{ ...p }, p],
    assortment: { supplierSku: 'X', asOf: '2026-01-14', stock: 5, reserved: 1, incoming: 2,
      demand: 12, revenue: 2000, series: [10, 12], pack: 2, minimum: 4, fixed: 50, limit: 4, netUnit: 180 } }
  const shop: PulseShop = { id, label: id, market: 'ozon', count: 2, revision: '1',
    periods, lines: [], suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, cost: 100n, ready: true, before: 800n, after: 800n },
    points: periods.map(period => ({ ...p, period, contribution: 800n, cost: 100n })), outcomes: [] }
}

function context(...entries: Entry[]): Context {
  return { entries, shops: entries.map(e => e.shop), goal: null,
    snapshot: { stamp: 'test', safe: 900, gap: 0, period: '2026-01-08/2026-01-14', missing: [], net: 1600 } }
}

const checks = [ads476, price471, buy479]
for (const run of checks) {
  if (run(context(sample('А')))[0].status !== 'model') throw Error('Отклонена сверенная строка')
}
const edits: ((e: Entry, ctx: Context) => void)[] = [
  e => { e.shop = { ...e.shop } },
  e => { e.row.item = { ...e.row.item } },
  (e, ctx) => { ctx.entries.push(e) },
  (e, ctx) => { ctx.shops.push({ ...e.shop }) },
  e => { e.shop.profitBasis!.push({ ...e.row.item }) },
  e => { e.row.item.net = true },
  e => { e.row.item.direct = true },
  e => { e.row.item.pair[1].previous = 1 },
  e => { e.row.item.pair[1].current = 1 },
  e => { e.points[1].refunds = -1 },
  e => { e.points[1].ads++; e.points[1].delivery-- },
  e => { e.points[1].sales++; e.row.item.pair[1].sales++ },
  e => { e.row.after++; e.points[1].contribution++ },
  e => { e.points[1].cost = 101n },
  e => { e.points[1].period = e.points[0].period },
]
for (const edit of edits) {
  const entry = sample('А'), ctx = context(entry)
  edit(entry, ctx)
  for (const run of checks) {
    const cards = run(ctx)
    if (!cards.length || cards.some(c => c.status !== 'hold' || c.amount !== null)) {
      throw Error('Непроверенная строка прошла в расчёт: ' + run.name)
    }
  }
}
const shared = context(sample('А'), sample('Б'))
if (buy479(shared)[0].amount !== 450n) throw Error('Общий лимит использован дважды')
shared.entries[1].row.item.assortment!.limit = 8
if (buy479(shared)[0].status !== 'hold') throw Error('Разные лимиты одного артикула')
shared.entries[1].row.item.assortment!.limit = 4
shared.entries[1].row.item.unit = 'уп.'
if (buy479(shared)[0].status !== 'hold') throw Error('Разные единицы одного артикула')
