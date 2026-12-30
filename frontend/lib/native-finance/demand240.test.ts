import { demand } from './demand240'
import type { ProfitPeriod, PulseShop } from './types'
import type { Row236 } from './types236'

const shop: PulseShop = {
  id: '1', label: 'Тест', market: 'ozon', count: 2, revision: '1', lines: [], suggestions: {},
  periods: ['2025-02-01/2025-02-28', '2025-03-01/2025-03-31'],
}
const a: ProfitPeriod = { sales: 56000, qty: 56, refunds: 0, previous: 0, current: 0,
  fee: 100, delivery: 0, ads: 0, other: 0 }
const b = { ...a, sales: 37200, qty: 31 }
const row: Row236 = {
  item: { sku: '001', unit: 'шт', net: false, pair: [a, b] },
  ready: true, cost: 100n, before: 50300n, after: 34000n,
}
function observe(first: ProfitPeriod, last: ProfitPeriod) {
  return demand(shop, { ...row, item: { ...row.item, pair: [first, last] } })
}
const text = demand(shop, row)
for (const part of ['10,00 ₽', '12,00 ₽', '+20%', '−50%', 'в день', 'нельзя', 'эластичность']) {
  if (!text.includes(part)) throw new Error('Не показано наблюдение или ограничение: ' + part)
}
const flat = observe(a, { ...b, sales: 55800, qty: 62 })
if (!flat.includes('−10%') || !flat.includes('в день: 0%')) throw new Error('Сравните темп, а не объём месяца.')
const fractional = observe({ ...a, sales: 1001, qty: 3 }, { ...b, sales: 1002, qty: 3 })
if (!fractional.includes('+0,1%')) throw new Error('Нельзя округлять цены до сравнения.')

for (const patch of [{ direct: true }, { net: true }]) {
  if (demand(shop, { ...row, item: { ...row.item, ...patch } })) throw new Error('Нужна валовая выручка.')
}
for (const patch of [{ refunds: -1 }, { previous: 1 }, { current: 1 }, { qty: 0 }, { qty: 1.5 },
  { sales: -1 }, { sales: Number.MAX_SAFE_INTEGER + 1 }]) {
  if (observe({ ...a, ...patch }, b) || observe(a, { ...b, ...patch })) throw new Error('Несопоставимые продажи.')
}
for (const periods of [[], [shop.periods[0], shop.periods[0]], ['2025-02-29/2025-02-29', shop.periods[1]]]) {
  if (demand({ ...shop, periods }, row)) throw new Error('Несопоставимые периоды.')
}
