import { growth62 } from './growth62'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Entry } from './types250'

const a: ProfitPeriod = { sales: 10000, qty: 5, refunds: 0, fee: 500, ads: 500,
  delivery: 1000, other: 0, previous: 0, current: 0 }
const b = { ...a, sales: 15000, delivery: 1800, ads: 600 }
function sample(first = a, last = b): Entry {
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [first, last] }
  const shop: PulseShop = { id: 'A', label: 'Тест', market: 'ozon', revision: '1', count: 2,
    periods: ['2026-02-01/2026-02-28', '2026-03-01/2026-03-31'],
    lines: [], suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, ready: true, before: 3000n, after: 7100n, cost: 1000n },
    points: [], outcomes: [] }
}
function run(entry: Entry) {
  return growth62({ shops: [entry.shop], entries: [entry], snapshot: null, goal: null })
}
const [delivery, ads] = run(sample())
if (delivery.group !== 'Разбор' || delivery.store !== 'A' || delivery.sku !== '001' ||
    delivery.amount !== 300n || delivery.status !== 'check' || !delivery.detail.includes('10,00% → 12,00%')) {
  throw Error('Из роста на 8 ₽ только 3 ₽ сверх прежней доли.')
}
if (ads.amount !== 0n || ads.status !== 'fact' || !ads.detail.includes('5,00% → 4,00%')) {
  throw Error('Рост расходов при снижении доли не является перерасходом.')
}
const [rounded] = run(sample({ ...a, sales: 20000, delivery: 1 }, { ...a, sales: 30000, delivery: 2 }))
if (rounded.amount !== 1n) throw Error('Округлять нужно разницу, а не долю.')
if (run(sample(a, a)).length) throw Error('Нет роста.')
for (const patch of [{ sales: 0 }, { refunds: -5 }, { previous: 1 }]) {
  const rows = run(sample({ ...a, ...patch }))
  if (rows.length !== 2 || rows.some(r => r.status !== 'hold' || r.amount !== null)) throw Error('Нет базы.')
}
const entry = sample()
entry.shop.periods[1] = entry.shop.periods[0]
if (run(entry).length) throw Error('Периоды пересекаются.')
const duplicate = sample()
duplicate.shop.profitBasis!.push({ ...duplicate.row.item })
if (run(duplicate).length) throw Error('Повтор SKU.')
for (const flag of ['net', 'direct'] as const) {
  const incomplete = sample()
  incomplete.row.item[flag] = true
  if (run(incomplete).length) throw Error('Нужна полная валовая база.')
}
