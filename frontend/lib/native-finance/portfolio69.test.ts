import { portfolio69 } from './portfolio69'
import type { Item68 } from './input68'

const wb: Item68 = {
  market: 'wildberries', store: 'А', sku: '01', group: 'общий', period: '2026-01',
  qty: 4, stock: 2, incoming: 1, cost: 100n, net: 200n, sales: 800n, ads: 0n,
  days: 5, previous: 100n, missing: [],
}
const ozon = { ...wb, market: 'ozon', store: 'Б', cost: 80n, net: 160n, days: 7 }
const ym = { ...wb, market: 'yandex', store: 'В', cost: 50n, net: 120n, days: 10, previous: null }
const rows = [wb, ozon, ym]
const full = portfolio69([...rows, { ...wb }], 231n, 10)
if (full.length !== 4 || full[0].amount !== null || !full[0].detail.includes('0,01 ₽') ||
    !full[0].action.includes('Перенос')) throw Error('Один лимит без повторного учёта или автоматического переноса')
for (const [name, cost] of [['WB', 100n], ['Ozon', 80n], ['Яндекс Маркет', 50n]] as const) {
  if (!full.some(r => r.title.includes(name) && r.amount === cost && r.detail.includes('1 шт.')))
    throw Error('Учесть резерв количества и поставки в пути: ' + name)
}
if (!full.some(r => r.title.includes('Яндекс') && r.action.includes('задержку'))) throw Error('Риск крайнего срока')
const constrained = portfolio69(rows, 130n, 10)
if (constrained.length !== 3 || constrained.some(r => r.title.includes('WB')) ||
    constrained.reduce((sum, r) => sum + (r.amount ?? 0n), 0n) !== 130n)
  throw Error('Две площадки выгоднее одной при общем лимите')
const safe = portfolio69([wb, { ...ozon, missing: ['Комиссия'] }, ym], 300n, 7)
if (safe.length !== 2 || safe[1].amount !== 100n) throw Error('Пропуск неполных и поздних выплат')
for (const result of [portfolio69(rows, null, 10), portfolio69(rows, 200n, null),
  portfolio69([wb, { ...wb, stock: 0 }], 1000n, 10),
  portfolio69([{ ...wb, net: -1n }, { ...ozon, incoming: null }, { ...ym, days: null }], 500n, 10)]) {
  if (result.some(r => r.status !== 'hold' || r.amount !== null)) throw Error('Нет оснований для плана')
}
