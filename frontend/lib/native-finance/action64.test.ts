import { action64 } from './action64'
import type { Context, Insight } from './types250'

const ctx: Context = { entries: [], snapshot: null, goal: null, shops: [{
  id: 'А', market: 'ozon', label: 'Пример', revision: '1', count: 1, suggestions: {},
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], lines: [],
}] }
const base: Insight = { store: 'А', title: 'Доставка', detail: 'Строка 7', action: 'Сверьте тариф.',
  status: 'fact', amount: 12345n }
const rows: (Insight & { due?: string })[] = [
  base,
  { ...base, status: 'check', amount: -500n, due: '2026-02-28' },
  { ...base, status: 'model', sku: '01', due: '2026-02-29' },
  { ...base, status: 'hold', amount: null },
  { ...base, store: 'Б', amount: 0n },
]
const result = action64(ctx, rows)
if (result.length !== rows.length || result.some((r, i) => r.amount !== rows[i].amount ||
    r.store !== rows[i].store || r.sku !== rows[i].sku || r.status !== rows[i].status ||
    !r.detail.startsWith(base.detail) || !r.action.startsWith(base.action) || !r.action.includes('Критерий:')))
  throw Error('Сохраните очередь, суммы и исходные указания.')
if (!result[0].detail.includes('123,45') || !result[0].action.includes('до копейки') ||
    !result[0].action.includes('Срок не указан') || result[0].action.includes('2026-01-14'))
  throw Error('Изменение расходов не задаёт срок.')
if (!result[1].action.includes('2026-02-28') || result[2].action.includes('2026-02-29') ||
    !result[2].action.includes('отклонение') || result[3].detail !== base.detail ||
    !result[4].action.includes('один магазин')) throw Error('Сроки, оценка или привязка к магазину.')
if (base.action !== 'Сверьте тариф.' || base.detail !== 'Строка 7' ||
    action64(ctx, result).some((r, i) => r.action !== result[i].action || r.detail !== result[i].detail) ||
    action64(ctx, []).length) throw Error('Повтор не должен добавлять строки или дублировать текст.')
