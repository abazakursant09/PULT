import { cost264 } from './cost264'
import type { Entry } from './types250'

function sample(): Entry {
  const periods = ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14']
  const a = { sales: 301, refunds: 0, fee: 0, delivery: 0, ads: 0, other: 0, qty: 2, previous: 0, current: 0 }
  const b = { ...a, sales: 481, qty: 3 }
  return {
    shop: { id: '1', market: 'ozon', label: 'Тест', periods, lines: [], suggestions: {}, revision: 'v', count: 2 },
    row: { item: { sku: '001', unit: 'шт', net: false, pair: [a, b] },
      ready: true, before: 101n, after: 121n, cost: 120n },
    points: [{ ...a, period: periods[0], contribution: 101n, cost: 100n },
      { ...b, period: periods[1], contribution: 121n, cost: 120n }],
    outcomes: [],
  }
}

function run(...entries: Entry[]) {
  return cost264({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const entry = sample()
entry.row.cost = null
const result = run(entry)
check(result.every(r => r.store === '1' && r.group === 'Разбор' && r.sku === '001'), 'Область расчёта')
check(result.find(r => r.title.startsWith('Восстановлена'))?.amount === 120n, 'Цена за точный период')
check(result.find(r => r.title.startsWith('Динамика'))?.amount === 160n, 'Рост общих затрат')
const effect = result.find(r => r.title.startsWith('Влияние'))
check(effect?.amount === -60n && effect.detail.includes('1,00'), 'Цена отдельно от объёма')
const cap = result.find(r => r.status === 'model')
check(cap?.amount === 160n && cap.action.includes('1,09'), 'Округление предела вниз без потери долей')
check(entry.row.cost === null, 'Без изменения входных данных')

const missing = sample()
missing.points[0].period = '2026-01-25/2026-01-31'
check(!run(missing).some(r => r.status === 'fact'), 'Не брать прошлую цену с соседней даты')
missing.row.cost = null
missing.points.pop()
check(run(missing).every(r => r.status === 'hold'), 'Не заменять отсутствующую цену')
for (const change of [
  (e: Entry) => { e.row.item.pair[1].qty = 0 },
  (e: Entry) => { e.row.item.pair[0].previous = 1 },
  (e: Entry) => { e.row.item.pair[1].refunds = -1 },
  (e: Entry) => { e.shop.periods[0] = '2026-02-01/2026-02-06' },
  (e: Entry) => { e.points.push(e.points[0]) },
  (e: Entry) => { e.points[1].cost = 121n },
  (e: Entry) => { e.points[0].contribution = 99n },
  (e: Entry) => { e.row.item.direct = true },
]) {
  const e = sample()
  change(e)
  const held = run(e)
  check(held.length === 1 && held[0].status === 'hold' && held[0].amount === null, 'Запрет сравнения')
}
check(run(sample(), sample()).length === 1, 'Дубликат SKU')
const loss = sample()
loss.row.item.pair[1].delivery = loss.points[1].delivery = 500
loss.row.after = loss.points[1].contribution = -379n
check(!run(loss).some(r => r.status === 'model'), 'Нет допустимой цены при убытке до закупки')
