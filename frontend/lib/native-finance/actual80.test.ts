import { actual80 } from './actual80'
import type { Action80, Fact80, Run80 } from './business80'

const a: Action80 = { id: 'A', store: 'М', sku: '001', kind: 'Закупка', qty: 4,
  gain: 500, cost: 800, units: 0, warehouse: 'Склад', source: 'Заявка', refs: ['План А'] }
const b: Action80 = { ...a, id: 'B', store: 'Н', kind: 'Реклама', gain: 100, refs: ['План Б'] }
const f: Fact80 = { id: 'A', store: 'М', sku: '001', kind: 'Закупка', qty: 4, gain: -50, refs: ['Акт А'] }
const g: Fact80 = { ...f, id: 'B', store: 'Н', kind: 'Реклама', gain: 200, refs: ['Акт Б'] }
function run(selected: Action80[], facts: Fact80[]) {
  const input: Run80 = { selected, facts, actions: [a, b], lines: [], budget: 2000, available: 8 }
  return actual80(input)
}

const rows = run([a, { ...a }, b], [g, f, { ...f }, { ...g, id: 'C' }])
const [total, first, second] = rows
if (rows.length !== 3 || total.store !== undefined || total.amount !== -450n || total.status !== 'fact' ||
    !['6,00', '1,50', '−4,50'].every(s => total.detail.includes(s)) ||
    first.store !== 'М' || first.sku !== '001' || first.amount !== -550n ||
    !first.detail.endsWith(' Источник: План А; Акт А') || second.store !== 'Н' || second.amount !== 100n)
  throw Error('Сверка без дублей, посторонних действий и повторного вычета затрат.')

for (const facts of [[], [{ ...f, id: 'a' }], [{ ...f, store: 'Н' }], [{ ...f, sku: '1' }],
  [{ ...f, kind: 'Распродажа' }], [{ ...f, qty: 2 }, { ...f, qty: 2 }],
  [f, { ...f, qty: 1 }], [f, { ...f, gain: 0 }], [{ ...f, refs: [] }], [{ ...f, gain: 0.1 }]]) {
  const [summary, held, ok] = run([a, b], [...facts, g])
  if (summary.status !== 'hold' || summary.amount !== null || held.status !== 'hold' ||
      held.amount !== null || ok.amount !== 100n) throw Error('Частичная сверка не даёт итога.')
}
if (run([a, { ...a, gain: 501 }], [f])[0].amount !== null ||
    run([a], [{ ...f, gain: 0 }])[0].amount !== -500n || run([], [f]).length)
  throw Error('Конфликт плана, подтверждённый ноль или пустой выбор.')
const max = Number.MAX_SAFE_INTEGER
if (run([{ ...a, gain: -max }], [{ ...f, gain: max }])[0].amount !== 2n * BigInt(max))
  throw Error('Потеря точности при вычислении отклонения.')
