import { capital63 } from './capital63'
import type { Context, Entry } from './types250'
import type { ProfitSku } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
function sample(sku: string, kind: 'buy' | 'ad' | 'move'): Entry {
  const p = { sales: 2000, qty: 10, ads: 0, delivery: 0, fee: 0, refunds: 0, previous: 0, current: 0, other: 0 }
  const item: ProfitSku = { sku, unit: 'шт', net: false, pair: [p, p] }
  if (kind === 'ad') {
    item.trial = { demand: 4, raw: 4, shift: 0, spread: 0, runs: 3, baselineError: 0, correctedError: 0,
      base: 200, test: 220, control: 2, treated: 2, stock: 5, forward: 0, reverse: 0, fixed: 0,
      rates: [0, 0, 0], baseRate: 0, ads: { control: 2, exposed: 4, attributed: 4, spend: 80, extraCosts: 20 } }
  } else {
    item.assortment = { asOf: '2026-01-14', supplierSku: 'X', stock: kind === 'buy' ? 5 : 50,
      reserved: 0, incoming: 0, pack: 2, minimum: 2, fixed: 20, demand: 7, limit: 2,
      revenue: 2000, netUnit: 200, series: [7, 7] }
    if (kind === 'move') item.assortment.calendar = {
      production: 1, shipping: 1, intake: 0, aged: 10, ageDays: 60, eta: null, daily: 1,
      offers: { move: { price: 150, fee: 20, limit: 2, days: 5 } },
    }
  }
  return { shop: { id: 'М-' + sku, label: 'Тест', market: 'ozon', periods, revision: '1',
    count: 2, suggestions: {}, lines: [], profitBasis: [item] },
    row: { item, ready: true, before: 1000n, after: 1000n, cost: 100n },
    points: periods.map(period => ({ ...p, period, cost: 100n, contribution: 1000n })), outcomes: [] }
}
function context(safe: number, ...entries: Entry[]): Context {
  return { entries, shops: entries.map(e => e.shop), goal: null, snapshot: {
    safe, stamp: 'test', gap: 0, net: null, missing: [], period: periods[1],
  } }
}
function hold(ctx: Context) {
  const rows = capital63(ctx)
  if (rows.length !== 1 || rows[0].status !== 'hold' || rows[0].amount !== null) throw Error('Нужна сверка')
}

const buy = sample('А', 'buy'), ad = sample('Б', 'ad'), move = sample('В', 'move')
buy.shop.market = 'wildberries'
move.shop.market = 'yandex'
const all = capital63(context(350, buy, ad, move))
if (all.length !== 4 || all[0].amount !== 410n || !all[0].detail.includes('остаток 0,00') ||
    all.slice(1).some(r => r.amount !== null || r.store !== 'М-' + r.sku)) throw Error('Три назначения без двойного учёта')
const tight = capital63(context(220, buy, ad, move))
if (tight[0].amount !== 230n || tight.some(r => r.sku === 'А')) throw Error('Не выбран лучший набор')
const limited = capital63(context(440, buy, sample('Г', 'buy')))
if (limited.length !== 2 || limited[0].amount !== 180n) throw Error('Повтор лимита поставщика')
const both = sample('Д', 'buy')
both.row.item.trial = ad.row.item.trial
if (capital63(context(320, both))[0].amount !== 180n) throw Error('Два варианта одного SKU')
hold(context(99, ad))
hold(context(1000, buy, buy))
hold({ ...context(100, ad), snapshot: null })
const gap = context(100, ad)
gap.snapshot!.gap = 1
hold(gap)
const incomplete = sample('Е', 'buy')
incomplete.row.cost = null
hold(context(900, incomplete))
const mismatch = sample('Ж', 'buy')
mismatch.row.item.assortment!.limit = 3
hold(context(900, buy, mismatch))
