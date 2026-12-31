import { risk268 } from './risk268'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const p = { qty: 10, sales: 10000, fee: 0, delivery: 1000, ads: 1000, other: 0,
  refunds: 0, previous: 0, current: 0 }
function sample(change: Partial<typeof p>, id = 'store'): Entry {
  const current = { ...p, ...change }
  const item: ProfitSku = { sku: '01', unit: 'шт', net: false, pair: [p, current] }
  const shop: PulseShop = { id, market: 'ozon', label: id, revision: '1', count: 1, lines: [],
    periods: ['2026-01-01/2026-01-10', '2026-01-11/2026-01-20'], suggestions: {}, profitBasis: [item] }
  const after = BigInt(current.sales - current.fee - current.delivery - current.ads - current.other) -
    BigInt(current.qty) * 500n
  return { shop, row: { item, ready: true, before: 3000n, after, cost: 500n }, points: [], outcomes: [] }
}
function run(...entries: Entry[]) {
  const ctx: Context = { entries, shops: entries.map(e => e.shop), goal: null, snapshot: null }
  return risk268(ctx)
}

const freight = sample({ delivery: 2000 })
const cards = run(freight)
check(cards.length === 4 && cards.every(c => c.group === 'Разбор' && c.store === 'store' && c.sku === '01'),
  'Четыре направления для одного товара')
check(cards[0].amount === 1000n && cards[0].detail.includes('20,00 ₽ → 30,00 ₽'),
  'Восстановление без сложения доставки и цены')
check(cards[1].amount === 600n && cards[1].detail.includes('26,00 ₽'), 'Девять выкупов вместо десяти')
check(cards[2].detail.includes('До 2 из 10') && cards[2].detail.includes('Минимум 8'),
  'Порог округляется вверх, а не до ближайшего целого')
check(cards[3].title.includes('доставка') && cards[3].action.includes('8 ед.'), 'Выбор при равном эффекте')

const ads = sample({ ads: 2000 }, 'other')
check(run(ads)[3].title.includes('реклама'), 'Снижение рекламы устойчивее изменения цены')
check(run(sample({ sales: 9000 }))[3].title.includes('цена'), 'Сценарий восстановления ценой')
check(run(freight, ads).length === 8, 'Одинаковые SKU разных магазинов независимы')
const fragile = run(sample({ delivery: 1100 }))
check(fragile[1].amount === -300n && fragile[2].detail.includes('До 0 из 10') &&
  fragile[3].status === 'hold', 'Положительный базовый эффект не гарантирует устойчивости')
const duplicate = run(freight, freight)
check(duplicate.length === 1 && duplicate[0].status === 'hold', 'Повторы не суммируются')
for (const row of [sample({ refunds: -100 }), sample({ qty: 0 }), sample({})]) {
  check(run(row).every(c => c.status === 'hold' && c.amount === null), 'Без основания нет эффекта')
}
const mismatch = sample({ delivery: 2000 })
mismatch.row.after += 1n
check(run(mismatch)[0].status === 'hold', 'Расходы должны сходиться до копейки')
