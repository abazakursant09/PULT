import { price471 } from './price471'
import type { ProfitSku, PulseShop } from './types'
import type { Context } from './types250'

const p = { qty: 10, sales: 10000, fee: 1000, delivery: 1000, ads: 500, other: 0,
  previous: 0, current: 0, refunds: 0 }
function sample(data = p, cost = 500n): Context {
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [p, data] }
  const shop: PulseShop = { id: 'A', label: 'Тест', market: 'ozon', count: 2, revision: '1',
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], lines: [], suggestions: {}, profitBasis: [item] }
  const after = BigInt(data.sales - data.fee - data.delivery - data.ads - data.other) - cost * BigInt(data.qty)
  const row = { item, cost, ready: true, before: 2500n, after }
  return { entries: [{ shop, row, points: [], outcomes: [] }], shops: [shop], snapshot: null, goal: null }
}

const [card] = price471(sample())
if (card.status !== 'model' || card.amount !== 1037n || card.store !== 'A' || card.sku !== '001' ||
    !card.detail.includes('25,00 ₽') || !card.detail.includes('0,00 ₽') || !card.action.includes('меньше 9')) {
  throw Error('При 9 выкупах 93,33 ₽ минус 9,33 ₽ комиссии сохраняют вклад.')
}
const [extra] = price471(sample({ ...p, sales: 10001 }))
if (extra.amount !== 1038n || !extra.detail.includes('0,07 ₽')) throw Error('Запас после округления')
const [loss] = price471(sample({ ...p, ads: 4000 }))
if (loss.amount !== 1037n || !loss.detail.includes('11,61 ₽')) throw Error('Отдельный порог безубыточности')

// With 50% commission, 3 kopecks leave only 1 after rounding; 4 leave 2.
const [tie] = price471(sample({ ...p, sales: 4, fee: 2, qty: 2, delivery: 0, ads: 0 }, 0n))
if (tie.amount !== 4n) throw Error('Половина копейки комиссии')

function reject(ctx: Context) {
  const [result] = price471(ctx)
  if (result.status !== 'hold' || result.amount !== null || !result.action) throw Error('Неполная база')
}
for (const change of [{ qty: 1 }, { refunds: -100 }, { current: 1 }, { previous: 1 }, { fee: p.sales }]) {
  reject(sample({ ...p, ...change }))
}
for (const change of [{ direct: true }, { net: true }]) {
  const ctx = sample()
  Object.assign(ctx.entries[0].row.item, change)
  reject(ctx)
}
for (const change of [{ ready: false }, { cost: null }, { after: 2501n }]) {
  const ctx = sample()
  Object.assign(ctx.entries[0].row, change)
  reject(ctx)
}
const partial = sample()
partial.shops[0].profitBasis = []
reject(partial)
const duplicate = sample()
duplicate.shops[0].profitBasis!.push({ ...duplicate.entries[0].row.item })
reject(duplicate)
