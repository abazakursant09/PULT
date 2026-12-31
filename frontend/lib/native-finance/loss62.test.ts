import { loss62 } from './loss62'
import type { ProfitSku, PulseShop } from './types'
import type { Entry } from './types250'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const p = { qty: 2, sales: 10000, fee: 500, delivery: 500, ads: 0, other: 0,
  refunds: 0, current: 0, previous: 0 }
function sample(id: string, delivery: number, ads: number): Entry {
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false,
    pair: [p, { ...p, sales: 10500, delivery, ads }] }
  const shop: PulseShop = { id, market: 'ozon', label: id, revision: 'v', periods,
    lines: [], count: 1, suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, ready: true, cost: 1000n, beforeCost: 1000n,
    before: 7000n, after: 8000n - BigInt(delivery + ads) },
    points: [{ ...p, period: periods[0], cost: 1000n, contribution: 7000n }], outcomes: [] }
}
function run(...entries: Entry[]) {
  return loss62({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}
const a = sample('A', 500, 2000)
const [loss, tie] = run(a, sample('B', 1500, 1000))
if (loss.store !== 'A' || loss.group !== 'Разбор' || loss.sku !== '001' ||
    loss.status !== 'fact' || loss.amount !== -1500n || !loss.title.includes('15,00 ₽') ||
    !loss.detail.includes('Реклама') || !loss.detail.includes('−20,00 ₽'))
  throw new Error('Падение вклада и расход на рекламу нужно различать')
if (tie.store !== 'B' || !tie.detail.includes('Логистика') || !tie.detail.includes('Реклама'))
  throw new Error('Равные факторы одного SKU в другом магазине')
if (run().length || run(sample('C', 500, 0), sample('D', 500, 500)).length)
  throw new Error('Без падения карточка не нужна')
for (const rows of [run(a, a), run({ ...a, points: [] }),
  run({ ...a, row: { ...a.row, cost: null } }), run({ ...a, row: { ...a.row, after: 1n } })]) {
  if (rows.length !== 1 || rows[0].status !== 'hold' || rows[0].amount !== null)
    throw new Error('Нельзя назначать фактор при неполной или противоречивой базе')
}
