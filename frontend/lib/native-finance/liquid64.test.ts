import { liquid64 } from './liquid64'
import type { Context, Entry } from './types250'
import type { ProfitSku } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
function entry(id: string, buy: boolean): Entry {
  const p = { qty: 10, sales: 2000, fee: 0, delivery: 0, ads: 0, other: 0, previous: 0, current: 0, refunds: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [p, p] }
  if (buy) item.assortment = {
    asOf: '2026-01-14', stock: 5, reserved: 0, incoming: 0, limit: 2, pack: 2, minimum: 2,
    fixed: 20, supplierSku: 'X', netUnit: 200, revenue: 2000, demand: 7, series: [7, 7],
  }
  else item.trial = {
    demand: 4, raw: 4, shift: 0, spread: 0, runs: 3, baselineError: 0, correctedError: 0,
    base: 200, test: 220, control: 2, treated: 2, stock: 5, forward: 0, reverse: 0, fixed: 0,
    rates: [0, 0, 0], baseRate: 0, ads: { control: 2, exposed: 4, attributed: 3, spend: 70, extraCosts: 10 },
  }
  return { shop: { id, label: id, market: 'ozon', periods, count: 2, revision: '1',
    lines: [], suggestions: {}, profitBasis: [item] },
    row: { item, ready: true, before: 1000n, after: 1000n, cost: 100n },
    points: periods.map(period => ({ ...p, period, contribution: 1000n, cost: 100n })), outcomes: [] }
}
function sample(safe: number, ...entries: Entry[]): Context {
  return { entries, shops: entries.map(e => e.shop), goal: null,
    snapshot: { stamp: 'test', period: periods[1], safe, gap: 0, missing: [], net: null } }
}
function blocked(ctx: Context) {
  const rows = liquid64(ctx)
  if (rows.length !== 1 || rows[0].status !== 'hold' || rows[0].amount !== null) throw Error('Нужна блокировка')
}
const ad = entry('А', false), buy = entry('Б', true)
const ctx = sample(500, ad, buy)
const [both] = liquid64(ctx)
if (both.store || both.amount !== 200n || both.status !== 'model' || !both.detail.includes('5,00 ₽') ||
    !both.detail.includes('3,00 ₽') || ctx.snapshot!.safe !== 500) throw Error('Общий запас до и после')
const [one] = liquid64(sample(500, ad))
if (one.store !== 'А' || one.amount !== 420n || one.detail.includes('1,20 ₽')) throw Error('Выгода не является платежом')
if (liquid64(sample(250, ad, buy))[0].amount !== 30n) throw Error('Учтите только выбранный вариант')
if (liquid64(sample(300, ad, buy))[0].amount !== 0n) throw Error('Ровно в пределах запаса')
const gap = sample(500, ad)
gap.snapshot!.gap = 37
blocked(gap)
if (!liquid64(gap)[0].detail.includes('0,37 ₽')) throw Error('Не показан дефицит')
blocked({ ...ctx, snapshot: null })
blocked(sample(0, ad))
blocked(sample(79, ad))
blocked(sample(500, ad, ad))
for (const change of [{ gap: null }, { safe: null }, { safe: 1.5 }, { period: periods[0] }]) {
  blocked({ ...ctx, snapshot: { ...ctx.snapshot!, ...change } })
}
