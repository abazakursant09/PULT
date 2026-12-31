import { buy479 } from './buy479'
import type { Context, Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
function entry(id: string): Entry {
  const p = { sales: 2000, qty: 10, delivery: 0, fee: 0, ads: 0, refunds: 0, other: 0, current: 0, previous: 0 }
  const item: ProfitSku = { sku: 'A', unit: 'шт', net: false, pair: [p, p], assortment: {
    asOf: '2026-01-14', stock: 5, reserved: 1, incoming: 2, limit: 8, fixed: 50, pack: 2,
    minimum: 4, netUnit: 200, revenue: 2000, demand: 12, series: [10, 12], supplierSku: '001',
  } }
  const shop: PulseShop = { id, label: id, market: 'ozon', periods, count: 2,
    revision: '1', lines: [], suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, ready: true, before: 1000n, after: 1000n, cost: 100n },
    points: periods.map(period => ({ ...p, period, contribution: 1000n, cost: 100n })), outcomes: [] }
}
function sample(safe: number | null): Context {
  const entries = [entry('S1'), entry('S2')]
  return { entries, shops: entries.map(e => e.shop), goal: null,
    snapshot: { safe, stamp: 'test', gap: 0, period: periods[1], net: 2000, missing: [] } }
}

const one = sample(899)
const lines = buy479(one)
if (lines.length !== 1 || lines[0].amount !== 450n || lines[0].store ||
    !lines[0].detail.includes('4,49') || !lines[0].detail.includes('2 пач.')) {
  throw Error('Общий лимит нельзя расходовать повторно')
}
if (buy479(sample(900))[0].amount !== 900n || buy479(sample(449))[0].amount !== null) {
  throw Error('Не учтён фиксированный расход на партию')
}
const shared = sample(900)
for (const e of shared.entries) e.row.item.assortment!.limit = 4
if (buy479(shared)[0].amount !== 450n) throw Error('Повтор лимита одного артикула')
for (const e of shared.entries) e.row.item.assortment!.incoming = 6
if (buy479(shared)[0].amount !== null) throw Error('Заказ сверх потребности')

const invalid: ((ctx: Context) => void)[] = [
  c => { c.snapshot = null },
  c => { c.snapshot!.safe = null },
  c => { c.snapshot!.safe = 0 },
  c => { c.snapshot!.gap = 1 },
  c => { c.snapshot!.gap = null },
  c => { c.snapshot!.period = periods[0] },
  c => { c.entries[0].row.item.assortment!.asOf = '2026-01-13' },
  c => { c.entries[0].row.cost = null },
  c => { c.entries[1] = c.entries[0] },
]
for (const change of invalid) {
  const ctx = sample(900)
  change(ctx)
  const [blocked] = buy479(ctx)
  if (blocked.status !== 'hold' || blocked.amount !== null) throw Error('Неподтверждённая закупка')
}
