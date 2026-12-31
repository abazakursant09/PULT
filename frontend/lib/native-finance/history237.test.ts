import { history } from './history237'
import type { PulseLine, PulseShop } from './types'

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка восстановления парных расходов.')
}

const periods = ['2024-07-01/2024-07-31', '2024-08-01/2024-08-31']
const shop: PulseShop = { id: '1', market: 'ozon', label: 'Тест', periods,
  revision: 'v', count: 2, suggestions: {}, lines: [] }
const current = { period: periods[1], before: 100, after: 150 }
const previous = { period: periods[0], before: 80, after: 100 }
// Simulate a legacy snapshot missing a top-level amount, not a zero.
const line = { key: 'delivery', title: 'Доставка', ref: 'Сверка', after: 150,
  basis: ['matched', 31], times: 2, points: [current, previous] } as PulseLine
const from = (...lines: PulseLine[]) => history({ ...shop, lines })
const restored = from(line, { ...line, key: 'ads:net' })
check(restored.length === 2 && restored[0].key === 'delivery' && restored[1].key === 'ads')
check(restored.every(m => m.before === 100 && m.after === 150 && m.direction === 'up'))
check(!from({ ...line, before: 100 }).length)
check(!from(line, line).length)
check(!from({ ...line, key: 'ads:part' }).length)
check(!from({ ...line, after: 151 }).length)
check(!from({ ...line, basis: ['matched', 30] }).length)
for (const points of [[current], [previous, current], [current, previous, previous],
  [current, { ...previous, after: 99 }], [current, { ...previous, period: '2023-07-01/2023-07-31' }],
  [{ ...current, before: NaN }, previous]]) {
  check(!from({ ...line, points }).length)
}

function doc(month: string, amount: number) {
  return { month, days: 31, result: [
    [1, 'Логистика', '001', 1, -amount, null, 'А', 'Товар', 1],
    [1, 'Логистика - отмена начисления', '001', 0, 10, null, 'А', 'Товар', 1],
    [1, 'Оплата за клик', null, 0, -50, null, null, null, 2],
  ] }
}
const a = doc('2024-07-01', 110), b = doc('2024-08-01', 160)
const saved = { ...shop, analysisPair: [a, b] }
const result = history(saved)
check(result.length === 2 && result[0].before === 100 && result[0].after === 150)
check(result[1].key === 'ads' && result[1].after === 50)
check(!history({ ...saved, market: 'wildberries' }).length)
check(!history({ ...saved, analysisPair: [b, a] }).length)
check(!history({ ...saved, analysisPair: [a, { ...b, days: 30 }] }).length)
check(!history({ ...saved, analysisPair: [a, { ...b, result: [...b.result, b.result[0]] }] }).length)
check(history({ ...saved, analysisPair: [a, { ...b, result: b.result.slice(0, 2) }] }).length === 1)
check(history({ ...saved, lines: [line, line] }).every(m => m.key !== 'delivery'))
