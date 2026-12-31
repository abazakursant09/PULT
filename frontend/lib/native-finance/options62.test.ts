import { options62 } from './options62'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry } from './types250'

function sample(): Context {
  const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
  const p = { qty: 10, sales: 2000, fee: 0, delivery: 0, ads: 0, other: 0, refunds: 0, previous: 0, current: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [p, p],
    trial: { demand: 3, raw: 3, shift: 0, spread: 1, runs: 3, baselineError: 0, correctedError: 0,
      base: 200, test: 220, control: 3, treated: 3, stock: 4, forward: 0, reverse: 0,
      fixed: 0, rates: [0, 0, 0], baseRate: 0,
      ads: { control: 2, exposed: 4, attributed: 3, spend: 70, extraCosts: 10 } },
    assortment: { asOf: '2026-01-14', stock: 5, reserved: 1, incoming: 2, limit: 8, fixed: 50,
      pack: 2, minimum: 4, netUnit: 200, revenue: 2000, demand: 12, series: [10, 12], supplierSku: 'X' } }
  const shop: PulseShop = { id: 'A', market: 'ozon', label: 'Тест', revision: '1', count: 2,
    periods, lines: [], suggestions: {}, profitBasis: [item] }
  const entry: Entry = { shop, row: { item, cost: 100n, ready: true, before: 1000n, after: 1000n },
    points: periods.map(period => ({ ...p, cost: 100n, contribution: 1000n, period })), outcomes: [] }
  return { shops: [shop], entries: [entry], goal: null,
    snapshot: { stamp: 'test', safe: 450, gap: 0, net: 1000, missing: [], period: periods[1] } }
}

const ctx = sample()
const lines = options62(ctx)
if (lines.length !== 4 || lines.some(l => l.store !== 'A' || l.sku !== '001' || l.group !== 'Разбор' ||
  !l.action || (l.status === 'model' ? !l.amount || l.amount <= 0n : l.status !== 'hold' || l.amount !== null))) {
  throw Error('Нарушен состав вариантов')
}
if (lines[0].amount !== 60n || lines[1].amount !== 120n || lines[2].amount !== 350n ||
    lines[3].amount !== null) throw Error('Нужен прирост, а не цена, атрибуция или бюджет')
ctx.snapshot = null
ctx.entries[0].row.item.trial = null
if (options62(ctx).some(l => l.amount !== null)) throw Error('Нет оснований для выгоды')

const loss = sample()
const e = loss.entries[0]
e.row.cost = 210n
e.row.before = e.row.after = -100n
for (const p of e.points) { p.cost = 210n; p.contribution = -100n }
Object.assign(e.row.item.assortment!, { stock: 0, reserved: 0, incoming: 0, fixed: 0 })
if (options62(loss)[3].amount !== 100n) throw Error('Модель вывода товара')
e.row.item.assortment!.incoming = 1
if (options62(loss)[3].amount !== null) throw Error('Не учтена поставка в пути')
const duplicate = sample()
duplicate.entries.push(duplicate.entries[0])
const held = options62(duplicate)
if (held.length !== 4 || held.some(l => l.status !== 'hold' || l.amount !== null)) throw Error('Дубль SKU')
const bad = sample()
bad.entries[0].row.item.trial!.ads!.extraCosts = 200
if (options62(bad)[1].amount !== null) throw Error('Расходы теста выше прироста')
bad.entries[0].row.item.pair[1].current = 1
if (options62(bad).some(l => l.amount !== null)) throw Error('Возвраты в базе')
