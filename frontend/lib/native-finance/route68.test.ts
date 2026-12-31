import { route68 } from './route68'
import type { Item68 } from './input68'

const a: Item68 = {
  market: 'ozon', store: 'А', sku: '001', period: '2026-01', group: 'Товар · 2 шт.',
  qty: 3, net: 1000n, sales: 3000n, cost: 200n, ads: 100n, previous: null,
  stock: null, incoming: null, days: null, missing: [],
}
const b: Item68 = { ...a, market: 'wildberries', store: 'Б', sku: 'Х', qty: 2, net: 800n }
const lines = route68([b, a])
const [line] = lines
if (lines.length !== 1 || line.store !== 'А' || line.sku !== '001' || line.amount !== 67n ||
    line.status !== 'fact' || !line.detail.includes('3,33 ₽') || !line.detail.includes('4,00 ₽') ||
    !line.action.includes('только при')) throw Error('Сравнение вклада, а не оборота или общей прибыли')
for (const change of [
  { group: null }, { group: '' }, { group: 'Товар · 1 шт.' }, { period: '2026-02' },
  { market: a.market }, { net: null }, { qty: null }, { qty: 0 }, { qty: 1.2 }, { missing: ['Комиссия'] },
]) {
  if (route68([a, { ...b, ...change }]).length) throw Error('Недоказанная связь или неполные данные')
}
if (route68([a, a, b]).length || route68([{ ...a, group: null }, { ...b, group: null }]).length) {
  throw Error('Дубль или отсутствие группы')
}
const [fraction] = route68([{ ...a, qty: 3, net: 1n }, { ...b, qty: 3, net: 2n }])
if (fraction.amount !== 0n || !fraction.detail.includes('менее копейки')) throw Error('Двойное округление')
const [loss] = route68([{ ...a, net: -300n }, { ...b, net: -50n }])
if (loss.amount !== 75n || !loss.action.includes('без положительного')) throw Error('Отрицательный вклад')
const huge = 10n ** 24n
if (route68([{ ...a, net: huge * 3n }, { ...b, net: huge * 2n + 1n }])[0].amount !== 1n) {
  throw Error('Потеря точности на больших суммах')
}
