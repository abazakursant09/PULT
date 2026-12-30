import { bridge63 } from './bridge63'
import type { Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const a = { sales: 10000, qty: 3, refunds: 0, current: 0, previous: 0,
  fee: 500, delivery: 200, ads: 100, other: 50 }
const b = { sales: 12000, qty: 3, refunds: -4000, current: 1, previous: 1,
  fee: 600, delivery: 300, ads: 80, other: 51 }
const item: ProfitSku = { sku: '001', unit: 'шт', pair: [a, b], net: false }
const shop: PulseShop = { id: 'A', market: 'ozon', label: 'Пример', revision: 'v', periods,
  lines: [], count: 1, suggestions: {}, profitBasis: [item] }
const entry: Entry = { shop, points: [], outcomes: [],
  row: { item, ready: true, before: 6150n, after: 5769n, beforeCost: 1000n, cost: 1100n } }
function run(...entries: Entry[]) {
  return bridge63({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}
const [fact] = run(entry)
if (fact.status !== 'fact' || fact.store !== 'A' || fact.sku !== '001' || fact.amount !== -381n ||
    !['Продажи: +20,00', 'возвраты: −40,00', 'закупка: +18,00', 'комиссия: −1,00',
      'доставка: −1,00', 'реклама: +0,20', 'прочие: −0,01', 'Контроль: −3,81', 'расхождение 0,00']
      .every(part => fact.detail.includes(part))) throw new Error('Сверка семи статей и двух видов возвратов')

function net(id: string, increase: number): Entry {
  const p = { ...a, fee: 0 }
  const sku: ProfitSku = { ...item, net: true, pair: [p, { ...p, sales: p.sales + increase }] }
  return { ...entry, shop: { ...shop, id, profitBasis: [sku] },
    row: { ...entry.row, item: sku, cost: 1000n, before: 6650n, after: 6650n + BigInt(increase) } }
}
const rows = run(net('A', 0), net('B', 1))
if (rows.length !== 2 || rows[0].amount !== 0n || rows[1].amount !== 1n ||
    !rows[1].detail.includes('комиссия уже в продажах')) throw new Error('Нетто, ноль и рост по магазинам')
for (const cases of [run(entry, entry), run({ ...entry, row: { ...entry.row, beforeCost: null } }),
  run({ ...entry, row: { ...entry.row, before: 6151n, after: 5770n } }),
  run({ ...entry, row: { ...entry.row, item: { ...item, pair: [a, { ...b, previous: 4 }] } } })]) {
  if (cases.length !== 1 || cases[0].status !== 'hold' || cases[0].amount !== null)
    throw new Error('Дубль, пропуск, одинаковое смещение на копейку или лишний возврат')
}
