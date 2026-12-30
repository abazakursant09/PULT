import { bounds416 } from './bounds416'
import type { Entry, Outcome } from './types250'

function check(ok: boolean, reason: string): void {
  if (!ok) throw new Error(reason)
}

const periods = ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14', '2026-02-15/2026-02-21']
const historyRows: Outcome[] = periods.map((period, i) => ({
  period, kind: 'price', actual: [-101n, 50n, 200n][i], expected: [0n, 100n, 100n][i],
}))
function sample(outcomes: Outcome[], id = '1', sku = '001'): Entry {
  const p = { sales: 1000, qty: 1, fee: 0, refunds: 0, delivery: 0, ads: 0, other: 0, previous: 0, current: 0 }
  return {
    shop: { id, label: 'Пример', market: 'ozon', revision: 'r', count: 3,
      periods: periods.slice(1), lines: [], suggestions: {} },
    row: { item: { sku, unit: 'шт', net: false, pair: [p, p] }, ready: true, cost: 100n, before: 0n, after: 0n },
    points: [], outcomes,
  }
}
function run(...entries: Entry[]) {
  return bounds416({ entries, shops: entries.map(e => e.shop), goal: null, snapshot: null })
}
const [range] = run(sample(historyRows))
check(range.status === 'fact' && range.store === '1' && range.sku === '001', 'Область истории')
check(['Наблюдений: 3', '−1,01', '+0,50', '+2,00', '0,84'].every(s => range.detail.includes(s)),
  'Границы, округление среднего и ошибка без взаимозачёта')
check(run(sample([...historyRows].reverse()))[0].detail === range.detail, 'Порядок записей')
check(run(sample([])).length === 0, 'Нет выбранных решений')
for (const rows of [historyRows.slice(0, 2), [...historyRows, historyRows[0]],
  [...historyRows, { ...historyRows[1], actual: 99n }],
  [...historyRows, { ...historyRows[1], period: '2026-02-12/2026-02-18' }]]) {
  const result = run(sample(rows))
  check(result.length === 1 && result[0].status === 'hold' && result[0].amount === null,
    'Не выдавать диапазон по недостаточным или повторным наблюдениям')
}
const mixed = run(sample([...historyRows, { ...historyRows[0], kind: 'ads' },
  { ...historyRows[1], kind: 'freight' }]), sample([historyRows[0]], '2'), sample([historyRows[0]], '1', '002'))
check(mixed.length === 5 && mixed.filter(r => r.status === 'fact').length === 1 &&
  mixed.every(r => r.amount === null), 'Не объединять магазины, товары и альтернативы')
check(run(sample(historyRows), sample(historyRows))[0].status === 'hold', 'Повтор в другой записи')
