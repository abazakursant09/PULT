import { action411 } from './action411'
import type { Entry, Point } from './types250'
import type { ProfitPeriod } from './types'

function sample(ads: number[], delivery: number[]): Entry {
  const points: Point[] = ads.map((amount, i) => {
    const day = '2026-02-0' + (i + 1)
    return { period: day + '/' + day, qty: 10, sales: 10000, fee: 1000, refunds: 0, other: 0,
      ads: amount, delivery: delivery[i], cost: 500n, contribution: BigInt(4000 - delivery[i] - amount) }
  })
  const pair = (p: Point): ProfitPeriod => ({ ...p, previous: 0, current: 0 })
  return {
    points, outcomes: [],
    shop: { id: '1', label: 'Тест', market: 'ozon', revision: '1', count: 2, lines: [], suggestions: {},
      periods: points.slice(-2).map(p => p.period) },
    row: { ready: true, cost: 500n, before: points[2].contribution, after: points[3].contribution,
      item: { sku: '01', unit: 'шт', net: false, pair: [pair(points[2]), pair(points[3])] } },
  }
}

function run(...entries: Entry[]) {
  return action411({ entries, shops: [entries[0].shop], snapshot: null, goal: null })
}
const rising = [100, 200, 300, 400]
const flat = [100, 100, 100, 100]
const both = sample(rising, rising)
const cards = run(both)
const best = cards[0]
if (cards.length !== 1 || best.status !== 'model' || best.amount !== 100n || !best.title.includes('рекламу') ||
    !best.detail.includes('3,00 ₽') || !best.detail.includes('−2,60 ₽') || !best.action.includes('меньше 10') ||
    !best.action.includes('32,00 ₽')) throw Error('Выбор по риску потери выкупа, потолок и отмена')
const freight = run(sample(flat, rising))[0]
if (!freight.title.includes('доставку') || !freight.detail.includes('−2,70 ₽')) throw Error('Доставка')
if (run(sample(flat, [100, 300, 300, 400])).length || run(both, both).length) throw Error('Разовый рост или повтор SKU')
const volume = sample(flat, rising)
volume.points[1].qty = 5
if (run(volume).length) throw Error('Рост суммы не означает роста на выкуп')
const outcomes = both.points.slice(1).map(p => ({
  kind: 'ads' as const, period: p.period, expected: 100n, actual: -200n,
}))
const historical = run({ ...both, outcomes })[0]
if (!historical.detail.includes('−2,00 ₽') || !historical.detail.includes('Причинность не установлена')) {
  throw Error('Нужна история без причинного вывода')
}
for (const last of [{ kind: 'price' as const }, { actual: 1n }, { period: outcomes[0].period }]) {
  const incomplete = [...outcomes.slice(0, 2), { ...outcomes[2], ...last }]
  if (run({ ...both, outcomes: incomplete })[0].detail.includes('Исторический ориентир')) {
    throw Error('Недостаточно сопоставимых исходов')
  }
}
if (run({ ...both, points: both.points.slice(-2) }).length || run({ ...both, row: { ...both.row, cost: null } }).length) {
  throw Error('Нужны три периода и себестоимость')
}
