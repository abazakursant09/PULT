import { recover63 } from './recover63'
import type { Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

function sample(id: string, delivery: number, ads: number, cost = 1000n): Entry {
  const a = { qty: 2, sales: 10000, fee: 500, delivery: 500, ads: 0, other: 0,
    refunds: 0, current: 0, previous: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [a, { ...a, delivery, ads }] }
  const shop: PulseShop = { id, market: 'ozon', label: id, revision: '1', count: 2,
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
    lines: [], suggestions: {}, profitBasis: [item] }
  const before = 9000n - 2n * cost
  const after = 9500n - BigInt(delivery + ads) - 2n * cost
  return { shop, row: { item, ready: true, before, after, beforeCost: cost, cost },
    points: [{ ...a, period: shop.periods[0], contribution: before, cost }], outcomes: [] }
}

function run(...entries: Entry[]) {
  return recover63({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}

const a = sample('A', 300, 2000)
const b = sample('B', 1500, 1000)
const [ads, tie] = run(a, b)
if (ads.store !== 'A' || ads.sku !== '001' || ads.group !== 'План' || ads.status !== 'model' ||
    ads.amount !== 1800n || !ads.detail.includes('Реклама') || !ads.detail.includes('−20,00') ||
    !ads.action.includes('70,00') || !ads.action.includes('следующий полный период')) {
  throw Error('Цель восстановления должна учитывать компенсирующие изменения')
}
if (tie.store !== 'B' || tie.amount !== 2000n || !tie.detail.includes('Логистика') ||
    !tie.detail.includes('Реклама')) throw Error('Равные факторы не складываются повторно')
const [negative] = run(sample('C', 1000, 0, 5000n))
if (negative.amount !== 1500n || !negative.action.includes('До нуля')) throw Error('Цель при убытке')
if (run().length || run(sample('D', 500, 0), sample('E', 100, 0)).length) throw Error('Нет падения')
for (const lines of [run(a, a), run({ ...a, points: [] }), run({ ...a, row: { ...a.row, cost: null } })]) {
  if (lines.length !== 1 || lines[0].status !== 'hold' || lines[0].amount !== null) {
    throw Error('Неподтверждённая цель')
  }
}
