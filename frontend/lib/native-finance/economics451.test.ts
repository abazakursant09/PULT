import { economics451 } from './economics451'
import type { Context } from './types250'
import type { ProfitSku, PulseShop } from './types'

function sample(net = false): Context {
  const old = { sales: 1000, refunds: 0, qty: 2, current: 0, previous: 0,
    fee: 0, delivery: 0, ads: 0, other: 0 }
  const now = { sales: net ? 1900 : 2000, refunds: -500, qty: 4, current: 1, previous: 0,
    fee: net ? 0 : 100, delivery: 200, ads: 50, other: 25 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net, pair: [old, now] }
  const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
  const shop: PulseShop = { id: 'S', market: 'ozon', label: 'Тест', periods, count: 2,
    revision: '1', lines: [], suggestions: {}, profitBasis: [item] }
  return { shops: [shop], goal: null, snapshot: null, entries: [{
    shop, row: { item, ready: true, before: 600n, after: 225n, cost: 300n }, outcomes: [],
    points: [{ ...old, period: periods[0], contribution: 600n, cost: 200n },
      { ...now, period: periods[1], contribution: 225n, cost: 300n }],
  }] }
}

for (const net of [true, false]) {
  const lines = economics451(sample(net))
  const [line] = lines
  if (lines.length !== 1 || line.store !== 'S' || line.sku !== '001' || line.group !== 'Разбор' ||
      line.amount !== 225n || line.status !== 'fact' || !line.detail.includes('11,25') ||
      !line.detail.includes('3 × 3,00') || (net && !line.detail.includes('уже учтена'))) {
    throw Error('Повтор комиссии или себестоимости возврата')
  }
}

const prior = sample()
const { row, points } = prior.entries[0]
row.item.pair[1].previous = 1
row.item.pair[1].refunds = points[1].refunds = -1000
row.after = points[1].contribution = -75n
if (economics451(prior)[0].amount !== -75n) throw Error('Возврат по прежней себестоимости')
points[0].cost = null
if (economics451(prior)[0].status !== 'hold') throw Error('Подмена неизвестной себестоимости')

const mismatch = sample()
mismatch.entries[0].row.after = mismatch.entries[0].points[1].contribution = 224n
const [gap] = economics451(mismatch)
if (gap.status !== 'check' || gap.amount !== null || !gap.detail.includes('+0,01')) {
  throw Error('Не замечено расхождение на копейку')
}

const invalid: ((ctx: Context) => void)[] = [
  c => { c.entries[0].row.cost = null },
  c => { c.entries[0].row.item.net = true },
  c => { c.entries[0].row.item.pair[1].current = 5 },
  c => { c.entries[0].points[1].ads++ },
  c => { c.entries.push(c.entries[0]) },
  c => { c.entries.length = 0 },
]
for (const change of invalid) {
  const ctx = sample()
  change(ctx)
  const lines = economics451(ctx)
  if (lines.length !== 1 || lines[0].status !== 'hold' || lines[0].amount !== null) {
    throw Error('Неполный или повторный вклад')
  }
}
