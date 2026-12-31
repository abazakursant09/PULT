import { verify62 } from './verify62'
import type { Entry, Outcome } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}
const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const fact: Outcome = { period: periods[1], kind: 'ads', expected: 800n, actual: -125n }
function entry(id: string, outcomes: Outcome[], choices = [periods[0]]): Entry {
  const item = { sku: 'Т-1', unit: 'шт', direct: false }
  return { shop: { id, periods, profitBasis: [item] },
    row: { item, ready: true, before: 200n, after: 75n, cost: 10n },
    outcomes, choices, points: [] } as unknown as Entry
}
function run(...entries: Entry[]) {
  return verify62({ entries, shops: [...new Set(entries.map(e => e.shop))], goal: null, snapshot: null })
}
const a = entry('А', [fact, { ...fact }])
const b = entry('Б', [{ ...fact, actual: 0n, kind: 'price' }])
b.row.after = b.row.before
const rows = run(a, a, b)
check(rows.length === 2 && rows[0].amount === -125n && rows[1].amount === 0n, 'Повторы, знак и нулевой факт')
check(rows[0].store === 'А' && rows[1].store === 'Б' && rows[0].sku === 'Т-1' &&
  rows[0].group === 'Разбор' && rows[0].status === 'fact', 'Привязка к магазину и SKU')
check(['8,00', '1,25', '9,25', 'Причина изменения не установлена'].every(s => rows[0].detail.includes(s)), 'Сверка без причинности')
for (const outcomes of [[], [{ ...fact, period: periods[0] }], [fact, { ...fact, expected: 1n }],
  [fact, { ...fact, kind: 'freight' as const }], [{ ...fact, actual: 5n }]]) {
  const [held] = run(entry('А', outcomes))
  check(held.status === 'hold' && held.amount === null && !!held.action, 'Без подтверждения нет суммы')
}
check(run(entry('А', [], [periods[1]]))[0].action.includes('следующий'), 'Инструкция для новой выгрузки')
check(run(a, entry('А', [fact]))[0].amount === null, 'Неоднозначный магазин')
const gap = entry('В', [fact])
gap.shop.periods = ['2025-12-25/2025-12-31', periods[1]]
gap.choices = [gap.shop.periods[0]]
check(run(gap)[0].amount === null, 'Пропуск между периодами')
check(run().length === 0, 'Нет данных')
