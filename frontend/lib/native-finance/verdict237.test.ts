import type { Snapshot } from './home236'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import { verdict } from './verdict237'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const p = { sales: 100, refunds: 0, fee: 0, delivery: 0, ads: 0, other: 0, qty: 1, previous: 0, current: 0 }
const item: ProfitSku = { sku: '01', unit: 'шт', net: true, pair: [p, p] }
const second = { ...item, sku: '02' }
const shop: PulseShop = {
  id: 'a', label: 'Тест', market: 'ozon', revision: '1', count: 2, lines: [], suggestions: {},
  periods: ['2026-01', '2026-02'], profitBasis: [item, second],
}
const row: Row236 = { item, ready: true, before: 10n, after: 80n, cost: 20n }
const other = { ...row, item: second, after: -30n }
const values = { a: [other, row] }
const s: Snapshot = { stamp: 'test', period: '2026-02', net: 0, safe: null, gap: null, missing: [] }

check(verdict([shop], values, s, false).amount === 0, 'Подтверждённый ноль')
check(verdict([shop], values, { ...s, net: -10 }, false).amount === -10, 'Подтверждённый убыток')
for (const snapshot of [null, { ...s, net: null }, { ...s, period: '2026-01' }, { ...s, missing: ['Налог'] }]) {
  const result = verdict([shop], values, snapshot, false)
  check(result.amount === 50 && result.title.includes('вклад'), 'Только вклад текущего периода')
}
check(verdict([shop], values, s, true).amount === null, 'Конфликт блокирует расчёт')
check(verdict([], {}, s, false).amount === null, 'Нет магазинов')
for (const a of [[row], [row, row], [row, { ...other, ready: false }],
  [row, { ...other, item: { ...second } }], [row, { ...other, after: 2n ** 60n }]]) {
  check(verdict([shop], { a }, s, false).amount === null, 'Нельзя суммировать неподтверждённые строки')
}
const direct = { ...item, direct: true }
check(verdict([{ ...shop, profitBasis: [direct] }], { a: [{ ...row, item: direct }] }, s, false).amount === null,
  'Прямая строка')
check(verdict([{ ...shop, partial: { period: '2026-02', rows: [] } }], values, s, false).amount === null,
  'Неполный отчёт')
const b = { ...shop, id: 'b', periods: ['2026-02', '2026-03'] }
check(verdict([shop, b], { ...values, b: values.a }, s, false).amount === null, 'Разные периоды')
