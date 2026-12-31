import { back } from './back238'
import type { PulseShop, ProfitPeriod } from './types'
import type { Row236 } from './types236'

function check(ok: boolean) {
  if (!ok) throw new Error('Неверная оценка повторных возвратов.')
}

const p: ProfitPeriod = { sales: 500, refunds: -70, fee: 0, delivery: 0, ads: 0,
  other: 0, qty: 2, previous: 0, current: 0 }
const row: Row236 = {
  item: { sku: '001', unit: 'шт', net: false, pair: [p, { ...p, refunds: 40 }] },
  ready: false, before: 0n, after: 0n, cost: null,
}
const shop: PulseShop = { id: 'Тест', label: 'Магазин', market: 'ozon', count: 2,
  revision: '1', periods: ['А', 'Б'], lines: [], suggestions: {}, profitBasis: [row.item] }
const first = { sku: '001', order: 'А', ref: 'Строка 1', status: 'open', outstanding: 20, amount: 900 }
const second = { ...first, order: 'Б', ref: 'Строка 2', outstanding: 35 }
function findings(...items: (typeof first)[]) {
  const store = { ...shop, returns219: { items, omitted: 0 } }
  return back(store, [row])
}

const found = findings(first, first, second, { ...second, sku: '002', ref: 'Строка 3' })
check(found.length === 1 && found[0].amount === 55 && found[0].level === 'confirmed')
check(found[0].id === JSON.stringify([shop.id, 'back', '001']) && found[0].tab === 4)
check(found[0].ref.includes(first.ref) && found[0].ref.includes(second.ref))
check(!findings(first, { ...first, ref: 'Дубль' }).length)
check(!findings(first, { ...second, ref: first.ref }).length)
check(!findings(first, second, { ...first, outstanding: 25 }).length)
for (const status of ['closed', 'hold', 'review']) check(!findings(first, { ...second, status }).length)
const signals = back(shop, [row, row])
check(signals.length === 1 && signals[0].level === 'signal' && signals[0].amount === 40)
check(!back({ ...shop, profitBasis: [] }, [row]).length)
const once: Row236 = { ...row, item: { ...row.item, pair: [p, { ...p, refunds: 0 }] } }
check(!back({ ...shop, profitBasis: [once.item] }, [once]).length)
