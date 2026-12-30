import { month65 } from './month65'
import type { PulseShop } from './types'
import type { Context, Insight } from './types250'

function shop(id: string): PulseShop {
  return { id, market: 'ozon', label: 'Тест', revision: '1', count: 1,
    periods: ['2026-01', '2026-02'], lines: [], suggestions: {} }
}
const shops = ['А', 'Б', 'В', 'Г'].map(shop)
const ctx: Context = { shops, entries: [], snapshot: null, goal: null }
const deficit: Insight = { store: 'А', sku: '01', status: 'check', title: 'Дефицит',
  detail: 'Партия 17', action: 'Сверьте остаток партии 17.', amount: -1234n }
const claim: Insight = { ...deficit, title: 'Удержание', detail: 'Акт 3, строка 42',
  action: 'Запросите расшифровку.', amount: 50000n }
const model: Insight = { ...claim, store: 'Б', status: 'model', title: 'Изменение цены',
  detail: 'Партия 25', action: 'Проверьте цену.', amount: 9007199254740993n }
const hold: Insight = { ...claim, status: 'hold', title: 'Нет документа',
  detail: 'Нет акта за январь', action: 'Загрузите акт.' }
const rows = [hold, deficit, { ...deficit }, claim, model, { ...hold, store: 'В' },
  { ...claim, store: undefined }, { ...claim, store: 'чужой' }]
const plan = month65(ctx, rows)
if (plan.length !== 4 || new Set(plan.map(r => r.store)).size !== 4 ||
    plan.some(r => r.group !== 'План' || !r.action.includes('1–7') || !r.action.includes('8–21') ||
      !r.action.includes('22–30') || !r.detail.includes('не требования площадки'))) throw Error('План по магазинам')
const [a, b, c, d] = plan
if (a.store !== 'А' || a.amount !== -1234n || a.sku !== '01' || !a.detail.includes('−12,34 ₽') ||
    !a.action.includes(deficit.action) || a.detail.includes(claim.detail)) throw Error('Приоритет без сложения')
if (b.store !== 'Б' || b.amount !== model.amount || b.status !== 'model' ||
    !b.detail.includes('не гарантия')) throw Error('Сценарий не является фактом')
if (c.amount !== null || c.status !== 'hold' || !c.action.includes(hold.action) ||
    d.amount !== null || d.status !== 'hold' || d.sku) throw Error('Нет суммы без основания')
if (month65(ctx, [claim, deficit])[0].amount !== claim.amount) throw Error('Важен порядок входа')
const conflict = month65({ ...ctx, shops: [shops[0], shop('А')] }, rows)
if (conflict.length !== 1 || conflict[0].amount !== null || conflict[0].status !== 'hold') throw Error('Конфликт магазина')
if (rows[0] !== hold || hold.amount !== 50000n || month65({ ...ctx, shops: [] }, rows).length) throw Error('Изоляция')
