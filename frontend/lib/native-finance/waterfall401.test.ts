import { waterfall401 } from './waterfall401'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Entry } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const old = { qty: 10, sales: 10000, refunds: 0, previous: 0, current: 0,
  fee: 1000, delivery: 500, ads: 300, other: 200 }
const now = { ...old, sales: 10500, refunds: -800, current: 1, fee: 1100,
  delivery: 1401, ads: 200, other: 250 }
function sample(change: Partial<ProfitPeriod> = {}, net = false, id = 's'): Entry {
  const a = { ...old, fee: net ? 0 : old.fee }
  const b = { ...now, fee: net ? 0 : now.fee, ...change }
  const item: ProfitSku = { sku: '01', unit: 'шт', net, pair: [a, b] }
  const shop: PulseShop = { id, label: id, market: 'ozon', count: 2, revision: 'v1', lines: [],
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], suggestions: {}, profitBasis: [item] }
  const before = net ? 5000n : 4000n
  const after = BigInt(b.sales + b.refunds - b.fee - b.delivery - b.ads - b.other) -
    BigInt(b.qty - b.current) * 500n
  return { shop, row: { item, before, after, ready: true, cost: 500n }, outcomes: [],
    points: [{ ...a, period: shop.periods[0], contribution: before, cost: 400n },
      { ...b, period: shop.periods[1], contribution: after, cost: 500n }] }
}
function run(...entries: Entry[]) {
  return waterfall401({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}
function held(...entries: Entry[]) {
  const cards = run(...entries)
  check(cards.length === 1 && cards[0].status === 'hold' && cards[0].amount === null, 'Нельзя назначать причину')
}

const first = sample()
const [card] = run(first)
check(card.group === 'Разбор' && card.store === 's' && card.sku === '01' && card.status === 'fact',
  'Привязка подтверждённой строки')
check(card.amount === -901n && card.title.includes('Логистика') && card.action.includes('тариф'),
  'Главный фактор отдельно от общего падения')
for (const fragment of ['17,51 ₽', '6,00 ₽', 'Выручка: +5,00', 'Возвраты: −8,00', 'Комиссия: −1,00',
  'Логистика: −9,01', 'Реклама: +1,00', 'Прочие расходы: −0,50', 'Затраты на товары: −5,00']) {
  check(card.detail.includes(fragment), 'Сверка компонента: ' + fragment)
}
const tie = run(sample({ delivery: 1300 }))[0]
check(tie.title.includes('Логистика') && tie.title.includes('Возвраты') && tie.amount === -800n,
  'Равные факторы не суммируются в один')
const net = run(sample({}, true))[0]
check(net.status === 'fact' && net.detail.includes('Нетто') && !net.detail.includes('Комиссия:'),
  'Комиссия не вычитается из нетто повторно')
held(sample({ fee: 1 }, true))
const correction = run(sample({ ads: -50 }))[0]
check(correction.detail.includes('Реклама: +3,50') && correction.detail.includes('корректировки'),
  'Сторно расходов не заменяется модулем')
held(sample({ previous: 1 }))
held(sample({ current: 0 }))
const missing = sample()
missing.points[0].cost = null
held(missing)
const shifted = sample()
shifted.row.before++
shifted.row.after++
for (const point of shifted.points) point.contribution++
held(shifted)
const stale = sample()
stale.points[0].sales++
held(stale)
held(first, first)
check(run(first, sample({}, false, 'other')).length === 2, 'Магазины не смешиваются')
check(run(sample({ sales: 20000 })).length === 0, 'Без падения нет карточки')
