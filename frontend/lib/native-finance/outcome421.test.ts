import { outcome421 } from './outcome421'
import type { Context, Entry, Point } from './types250'

function sample(): Entry {
  const p = { qty: 1, sales: 1000, refunds: 0, ads: 200, delivery: 100, fee: 50,
    other: 0, previous: 0, current: 0 }
  const a: Point = { ...p, period: '2026-01-01/2026-01-07', contribution: 350n, cost: 300n }
  const b: Point = { ...a, period: '2026-01-08/2026-01-14', ads: 100, delivery: 131, contribution: 419n }
  return {
    shop: { id: 'S', market: 'ozon', label: 'Тест', periods: [a.period, b.period],
      count: 2, revision: '1', lines: [], suggestions: {} },
    row: { ready: true, before: 350n, after: 419n, cost: 300n,
      item: { sku: '001', unit: 'шт', net: false, pair: [p, { ...p, ads: 100, delivery: 131 }] } },
    points: [a, b], outcomes: [{ period: b.period, kind: 'ads', expected: 100n, actual: 69n }],
  }
}

function run(...entries: Entry[]) {
  const ctx: Context = { entries, shops: [entries[0].shop], snapshot: null, goal: null }
  return outcome421(ctx)
}

const entry = sample()
const [short] = run(entry)
if (short.amount !== -31n || short.store !== 'S' || short.sku !== '001' ||
    !short.title.includes('Недобор') || !short.action.includes('доставку') ||
    !short.action.includes('−0,31') || !short.detail.includes('+0,69') ||
    !short.detail.includes('не доказывает')) throw Error('Недобор и знак расхода')

entry.outcomes[0].expected = 68n
entry.points.push({ ...entry.points[1], period: '2026-01-15/2026-01-21', contribution: 900n })
const [over] = run(entry)
if (over.amount !== 1n || !over.action.includes('рекламу') || !over.action.includes('+1,00')) {
  throw Error('Превышение плана в связанном периоде')
}
entry.outcomes[0].expected = 69n
if (run(entry)[0].amount !== 0n) throw Error('Точное совпадение')
entry.outcomes.push({ period: entry.points[2].period, kind: 'price', expected: 480n, actual: 481n })
entry.outcomes.reverse()
if (run(entry).length !== 1 || !run(entry)[0].title.includes('Цена')) throw Error('Последнее действие')

const refund = sample()
refund.points[1].delivery = 100
refund.points[1].refunds = -31
if (!run(refund)[0].action.includes('возвраты')) throw Error('Знак возврата')

const invalid: ((e: Entry) => void)[] = [
  e => e.points.push({ ...e.points[1] }),
  e => e.outcomes.push({ ...e.outcomes[0] }),
  e => e.points.shift(),
  e => { e.points[0].period = '2025-12-31/2026-01-06' },
  e => { e.points[0].period = '2026-01-02/2026-01-07' },
  e => { e.outcomes[0].actual += 1n },
  e => { e.outcomes[0].period = '2026-01-15/2026-01-21' },
]
for (const change of invalid) {
  const e = sample()
  change(e)
  const [blocked] = run(e)
  if (blocked.status !== 'hold' || blocked.amount !== null) throw Error('Неподтверждённый результат')
}
if (run(sample(), sample())[0].status !== 'hold') throw Error('Повтор SKU')
if (run({ ...sample(), outcomes: [] }).length) throw Error('Дублирование learn311')
