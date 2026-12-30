import { forecast257 } from './forecast257'
import type { Entry, Point } from './types250'
import type { ProfitPeriod } from './types'

function entry(sku: string, values: bigint[]): Entry {
  const points: Point[] = values.map((contribution, i) => {
    const day = '2026-01-' + String(i + 1).padStart(2, '0')
    return { period: day + '/' + day, contribution, cost: 100n, qty: 1,
      sales: Number(contribution + 100n), ads: 0, delivery: 0, fee: 0, refunds: 0, other: 0 }
  })
  const [a, b] = points.slice(-2)
  const data = (p: Point): ProfitPeriod => ({ ...p, previous: 0, current: 0 })
  return {
    points, outcomes: [],
    shop: { id: 'магазин', label: 'Тест', market: 'ozon', revision: '1', count: 2,
      periods: [a.period, b.period], lines: [], suggestions: {} },
    row: { ready: true, cost: 100n, before: a.contribution, after: b.contribution,
      item: { sku, net: false, unit: 'шт', pair: [data(a), data(b)] } },
  }
}

function run(...entries: Entry[]) {
  return forecast257({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}

const rising = entry('01', [100n, 200n, 300n, 400n, 500n, 600n, 700n, 800n])
const reversal = entry('02', [100n, 200n, 300n, 400n, 300n])
const [first, second] = run(rising, reversal)
if (first.group !== 'Прогноз' || first.sku !== '01' || first.amount !== 900n ||
    !first.detail.includes('выбора: 0,20 ₽') || !first.detail.includes('повтор: 1,00 ₽') ||
    !first.detail.includes('тренд: 0,00 ₽') || !first.action.includes('умеренная')) {
  throw new Error('Первое решение должно использовать повтор, следующие — проверенный тренд.')
}
// At the reversal, the previous perfect trend still predicts 500, not 400.
if (second.sku !== '02' || second.amount !== 300n || !second.detail.includes('выбора: 1,50 ₽') ||
    !second.action.includes('Низкая') || run(reversal)[0].detail !== second.detail) {
  throw new Error('Выбор не должен видеть будущий результат или историю другого SKU.')
}
const warned = run({ ...rising, outcomes: [
  { kind: 'price', period: rising.points[5].period, expected: 150n, actual: -75n },
  { kind: 'ads', period: rising.points[6].period, expected: 90n, actual: 80n },
] })
if (warned[0].amount !== first.amount || warned[1]?.status !== 'check' ||
    !warned[1].detail.includes('−0,75 ₽') || !warned[1].detail.includes('не доказывает')) {
  throw new Error('Прошлое снижение требует предупреждения, а не корректировки прогноза.')
}
for (const incomplete of [
  entry('03', [100n, 200n, 300n, 400n]),
  { ...rising, points: rising.points.filter((_, i) => i !== 2) },
  { ...rising, points: rising.points.slice(0, -1) },
  { ...rising, row: { ...rising.row, cost: null } },
]) {
  const [card] = run(incomplete)
  if (card.status !== 'hold' || card.amount !== null) throw new Error('Нет сопоставимой истории.')
}
