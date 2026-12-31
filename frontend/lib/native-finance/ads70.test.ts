import { ads70 } from './ads70'
import type { Past70, Row70 } from './input70'

const prior: Past70 = { period: '2026-01-01/2026-01-07', qty: 5, sales: 5000n,
  net: 1000n, ads: 0n, forecast: 9999n }
const second = { ...prior, period: '2026-01-08/2026-01-14', net: 1200n }
const row: Row70 = { market: 'ozon', store: 'А', sku: '001', period: '2026-01-15/2026-01-21',
  qty: 7, sales: 7000n, cost: 500n, ads: 400n, net: 1350n, previous: 123n,
  missing: [], past: [prior, second] }
const [card] = ads70([row])
if (card.status !== 'fact' || card.amount !== 250n || card.sku !== row.sku || card.store !== row.store ||
    !card.detail.includes('11,00 ₽') || !card.detail.includes('не доказанный')) throw Error('Сравнение с базой')
if (ads70([{ ...row, net: 900n }])[0].amount !== -200n) throw Error('Снижение вклада')
if (ads70([{ ...row, net: 1100n }])[0].amount !== 0n) throw Error('Нулевая разница')
if (ads70([{ ...row, past: [prior, { ...second, ads: null }] }])[0].amount !== 350n) {
  throw Error('Неизвестный расход не равен нулю')
}
for (const past of [[], [{ ...prior, ads: 1n }], [{ ...prior, ads: null }], [prior, prior],
  [second, prior], [{ ...prior, period: '2026-01-01/2026-01-06' }],
  [{ ...prior, period: '2026-01-09/2026-01-15' }], [{ ...prior, qty: 0 }]]) {
  const [held] = ads70([{ ...row, past }])
  if (held.status !== 'hold' || held.amount !== null) throw Error('Ненадёжный контроль')
}
for (const change of [{ net: null }, { ads: null }, { missing: ['Комиссия'] }]) {
  if (ads70([{ ...row, ...change }])[0].amount !== null) throw Error('Неполный текущий период')
}
if (ads70([row, row])[0].status !== 'hold' || ads70([row, { ...row, store: 'Б' }]).length !== 2) {
  throw Error('Изоляция магазинов')
}
const huge = 10n ** 25n
if (ads70([{ ...row, net: huge + 1n, past: [{ ...prior, net: huge }] }])[0].amount !== 1n) {
  throw Error('Точность копеек')
}
