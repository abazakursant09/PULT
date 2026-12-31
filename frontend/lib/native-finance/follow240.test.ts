import { follow } from './follow240'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import type { Saved } from './types240'

const base = { sales: 1200, qty: 4, refunds: 0, previous: 0, current: 0,
  fee: 120, ads: 200, delivery: 150, other: 0 }
const now = { ...base, sales: 2100, qty: 6, ads: 180, delivery: 156 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [base, now] }
const shop: PulseShop = {
  id: '01', market: 'ozon', label: 'Север', costScope: 'demo', profitBasis: [item],
  periods: ['2024-02-27/2024-02-29', '2024-03-01/2024-03-03'],
  revision: '1', count: 1, lines: [], suggestions: {},
}
const row: Row236 = { item, ready: true, cost: 100n, before: 330n, after: 954n }
const saved: Saved = {
  scope: 'demo', store: '01', market: 'ozon', sku: '001', unit: 'шт', period: shop.periods[0],
  basis: JSON.stringify(base), after: '330', kind: 'price', target: '350', gain: '600', threshold: 6,
}

function contains(text: string | null, ...parts: string[]): void {
  if (!text || parts.some(part => !text.includes(part))) throw new Error('Неожиданный результат: ' + text)
}

contains(follow(shop, row, saved), '+6,24', '+6,00', '+0,24', '6 шт достигнут', 'не доказывает')
contains(follow(shop, row, { ...saved, kind: 'ads', target: '180', threshold: null }), 'Порог не задан')
contains(follow(shop, row, { ...saved, kind: 'ads', target: '120' }), 'не совпали')
// 102 / 4 = 25,5 коп. округляется до 26; текущий объём отличается.
contains(follow(shop, row, { ...saved, kind: 'freight', target: '102' }), 'Цель совпала')
contains(follow(shop, row, { ...saved, kind: 'freight', target: '101' }), 'не совпала')
contains(follow(shop, { ...row, after: -1n }, { ...saved, threshold: 7 }), 'откатить', 'не достигнут')

for (const patch of [{ scope: 'other' }, { store: '1' }, { market: 'yandex' }, { sku: '1' }, { unit: 'кг' }]) {
  if (follow(shop, row, { ...saved, ...patch }) !== null) throw new Error('Сопоставлены разные товары или магазины.')
}
contains(follow(shop, { ...row, ready: false }, saved), 'Сверьте товар')
contains(follow(shop, { ...row, item: { ...item } }, saved), 'Сверьте товар')
contains(follow({ ...shop, profitBasis: [item, item] }, row, saved), 'Сверьте товар')
contains(follow(shop, row, { ...saved, period: shop.periods[1] }), 'тот же период')
contains(follow(shop, row, { ...saved, period: '2024-01-01/2024-01-03' }), 'предыдущим периодом')
for (const end of ['2024-03-02/2024-03-04', '2024-03-01/2024-03-04', '2024-02-30/2024-03-03']) {
  contains(follow({ ...shop, periods: [saved.period, end] }, row, saved), 'равной длины')
}
for (const patch of [{ basis: '{}' }, { after: '331' }]) {
  contains(follow(shop, row, { ...saved, ...patch }), 'базу')
}
now.sales++
contains(follow(shop, row, saved), 'не подтверждена')
now.sales--
now.previous = 1
contains(follow(shop, row, saved), 'возвраты')
