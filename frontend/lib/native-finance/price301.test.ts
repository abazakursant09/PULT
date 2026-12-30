import { price301 } from './price301'
import type { ProfitSku, PulseShop } from './types'
import type { Context } from './types250'

function sample(): Context {
  const now = { qty: 2, sales: 1000, fee: 100, delivery: 100, ads: 200, other: 0,
    refunds: 0, current: 0, previous: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [{ ...now, sales: 1201 }, now] }
  const shop: PulseShop = { id: 'S', market: 'ozon', label: 'Тест', count: 2, revision: '1',
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
    lines: [], suggestions: {}, profitBasis: [item] }
  return { shops: [shop], entries: [{ shop, points: [], outcomes: [],
    row: { item, ready: true, cost: 300n, before: 201n, after: 0n } }], snapshot: null, goal: null }
}

const lines = price301(sample())
if (lines.length !== 4 || lines.some(l => l.store !== 'S' || l.sku !== '001' ||
    l.group !== 'Разбор' || !l.detail || !l.action)) throw Error('Состав разбора цены')
function amount(title: string) {
  return lines.find(l => l.title.includes(title))?.amount
}
if (amount('восстановления') !== 612n || amount('Минимальная') !== 500n) throw Error('Пороги цены')
// 1224 − 122 − 900 = 202; 1222 − 122 − 900 = 200, ниже цели 201.
if (amount('копейку') !== -2n) throw Error('Округление комиссии')
if (amount('одной продажи') !== -201n) throw Error('Постоянные расходы при снижении объёма')

const single = sample()
const row = single.entries[0].row
row.item.pair[1].qty = 1
row.item.pair[1].sales = 500
row.item.pair[1].fee = 50
row.after = -150n
if (!price301(single).some(l => l.title.includes('одной продажи') && l.detail.includes('−2,00'))) {
  throw Error('Расходы при нулевом объёме')
}

for (const reason of ['нетто', 'возврат', 'комиссия', 'сумма', 'стоимость', 'дробь']) {
  const ctx = sample()
  const r = ctx.entries[0].row
  if (reason === 'нетто') r.item.net = true
  if (reason === 'возврат') r.item.pair[0].previous = 1
  if (reason === 'комиссия') r.item.pair[1].fee = 1000
  if (reason === 'сумма') r.after = 1n
  if (reason === 'стоимость') r.cost = null
  if (reason === 'дробь') r.item.pair[1].qty = 1.5
  const result = price301(ctx)
  if (result.length !== 1 || result[0].status !== 'hold' || result[0].amount !== null ||
      !result[0].detail || !result[0].action) throw Error('Нет пояснения: ' + reason)
}
