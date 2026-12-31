import { persist426 } from './persist426'
import type { Entry, Outcome, Point } from './types250'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14', '2026-01-15/2026-01-21']
const p = { qty: 10, sales: 9000, fee: 0, delivery: 100, ads: 0, other: 0, refunds: 0, previous: 0, current: 0 }
const points: Point[] = periods.map((period, i) => ({
  ...p, period, contribution: [1000n, 1500n, 1300n][i], cost: 200n,
}))
const outcome: Outcome = { period: periods[1], kind: 'price', expected: 800n, actual: 500n }
const entry: Entry = {
  shop: { id: 'one', label: 'Тест', market: 'ozon', revision: '1', count: 3,
    periods: periods.slice(1), lines: [], suggestions: {} },
  row: { ready: true, before: 1500n, after: 1300n, cost: 200n,
    item: { sku: '001', unit: 'шт', net: false, pair: [p, p] } },
  points, outcomes: [outcome],
}
function run(change: Partial<Entry> = {}) {
  return persist426({ entries: [{ ...entry, ...change }], shops: [entry.shop], snapshot: null, goal: null })
}
function follow(change: Partial<Point>) {
  return run({ points: [points[0], points[1], { ...points[2], ...change }] })[0]
}
const partial = run()[0]
if (partial.amount !== 300n || partial.store !== 'one' || partial.sku !== '001' ||
    !partial.title.includes('частично') || !partial.detail.includes('3,00 ₽')) throw Error('Сравнение с базой')
if (!follow({ contribution: 1500n }).title.includes('сохранился')) throw Error('Сохранение прироста')
if (follow({ contribution: 950n }).amount !== -50n) throw Error('Снижение ниже базы')
if (run({ outcomes: [] }).length || run({ points: points.slice(0, 2) }).length ||
    run({ outcomes: [{ ...outcome, period: periods[2] }] }).length) throw Error('Пустая карточка')
for (const item of [
  follow({ period: '2026-01-16/2026-01-22' }),
  follow({ period: '2026-01-15/2026-01-20' }),
  follow({ period: '2026-01-14/2026-01-20' }),
  run({ outcomes: [outcome, { ...outcome, period: periods[2], actual: -200n }] })[0],
  run({ outcomes: [{ ...outcome, actual: 501n }] })[0],
]) {
  if (item.status !== 'hold' || item.amount !== null || !item.action) throw Error('Ненадёжная сверка')
}
