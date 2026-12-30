import { quality247, type Evidence247, type QualityShop247 } from './quality247'
import type { PulseShop, ProfitPeriod } from './types'
import type { Context, Point } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const sku = '001'
const p: ProfitPeriod = { qty: 3, sales: 4000, fee: 0, delivery: 100, ads: 0, other: 0,
  refunds: -100, previous: 0, current: 0 }
const point: Point = { ...p, period: 'А', contribution: 200n, cost: null }
const item = { sku, order: 'А', ref: 'Строка 7', status: 'open', outstanding: 150,
  amount: 99000, paid: 60, fees: { net: 25 }, reason: 'Требуется сверка' }
const reason = { sku, top: 'Не подошёл размер', blocked: false, count: 1,
  source: 'Отчёт о возвратах', refs: ['Строка 7'] }
const base: PulseShop = { id: '1', market: 'ozon', label: 'Тест', count: 2,
  periods: ['А', 'Б'], revision: '1', suggestions: {}, lines: [] }
const shop = { ...base, returns219: { items: [item], prevention: [reason], omitted: 0 } }
const ctx: Context = {
  shops: [shop], snapshot: null, goal: null,
  entries: [{ shop, row: { item: { sku, net: false, unit: 'шт', pair: [p, p] },
    ready: false, before: 0n, after: 0n, cost: null },
    points: [point, { ...point, period: 'Б', refunds: 210 }],
    outcomes: [{ kind: 'freight', period: 'Б', actual: 600n, expected: 100n }] }],
}
const all = quality247(ctx)
check(all.length === 6 && all.every(r => r.sku === sku && r.store === 'Тест'), 'Неверная область сверки.')
const [why, cost, reviews, batch, warning, effect] = all
check(why.status === 'fact' && why.title.includes(reason.top) && why.detail.includes(item.ref),
  'Потеряны причина и источник.')
check(cost.amount === 175n && cost.detail.includes('1,50 ₽') && cost.detail.includes('0,25 ₽'),
  'Возврат денег или компенсация учтены повторно.')
check(reviews.status === 'hold' && reviews.action.includes('текст'), 'Возврат не доказывает жалобу.')
check(batch.status === 'hold' && batch.action.includes('осмотренных'), 'Неизвестны факты по партии.')
check(warning.status === 'check' && warning.detail.includes('2,10 ₽') && warning.amount === null,
  'Рост суммы возвратов не равен убытку.')
check(effect.status === 'hold' && effect.action.includes('обратную'), 'Общая логистика не доказывает эффект.')
check(all.filter(r => r.amount !== null).length === 1, 'Одна сумма повторяется в разных выводах.')

const conflict = { ...base, returns219: { items: [item, item], prevention: [{ ...reason, blocked: true }] } }
const blocked = quality247({ ...ctx, shops: [conflict] })
check(blocked[0].status === 'hold' && blocked[1].status === 'hold' && blocked[1].amount === null,
  'Конфликт причины или повтор заказа не заблокирован.')
const incomplete = { ...base, returns219: { items: [{ ...item, fees: { net: null } }] } }
check(quality247({ ...ctx, shops: [incomplete] })[1].amount === null, 'Неизвестная доставка не равна нулю.')
check(quality247({ ...ctx, shops: [base], entries: [] }).length === 0, 'Нет оснований выбирать SKU.')

function extra(data: Evidence247) {
  const store: QualityShop247 = { ...base, quality247: { [sku]: data } }
  return quality247({ ...ctx, shops: [store], entries: [] })
}
const review = { id: '1', date: '2026-01-01', rating: 2, issue: 'Размер', ref: 'Отзыв 1' }
const feedback = extra({ reviews: [review, { ...review }, { ...review, id: '2', ref: 'Отзыв 2' }] })[2]
check(feedback.status === 'check' && feedback.title.includes('Размер') &&
  feedback.detail.includes('2 из 2') && feedback.amount === null, 'Повтор отзыва завысил число жалоб.')
check(extra({ reviews: [review, { ...review, rating: 4 }] })[2].status === 'hold',
  'Противоречие по отзыву не остановило расчёт.')

const lots = { supplier: 'Поставщик', expense: 12,
  previous: { batch: 'А', inspected: 3, defects: 2, loss: 100, ref: 'Акт 1' },
  current: { batch: 'Б', inspected: 5, defects: 1, loss: 120, ref: 'Акт 2' } }
const compared = extra({ lots })[3]
check(compared.status === 'fact' && compared.amount === 34n && compared.detail.includes('1/5'),
  'Потери не приведены к объёму текущей партии.')
check(extra({ lots: { ...lots, current: { ...lots.current, batch: 'А' } } })[3].status === 'hold',
  'Одну партию нельзя сравнивать с собой.')

const followup = { measure: 'Уточнение размеров', date: '2026-01-08', expense: 10,
  before: { start: '2026-01-01', end: '2026-01-07', sold: 3, returned: 2, cost: 100, ref: 'Рейс 1' },
  after: { start: '2026-01-08', end: '2026-01-14', sold: 5, returned: 1, cost: 170, ref: 'Рейс 2' } }
const measured = extra({ followup })[5]
check(measured.status === 'fact' && measured.amount === -14n && measured.detail.includes('не доказана'),
  'Неверная разница после расходов на меру.')
check(extra({ followup: { ...followup, after: { ...followup.after, start: '2026-01-07' } } })[5].status === 'hold',
  'Пересекающиеся периоды нельзя сравнивать.')
