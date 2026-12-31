import { learn311 } from './learn311'
import type { Entry, Outcome } from './types250'
import type { ProfitSku, PulseShop } from './types'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const p = { qty: 10, sales: 10000, fee: 500, delivery: 700, ads: 300, other: 0, refunds: 0, previous: 0, current: 0 }
function entry(outcomes: Outcome[], id = 's', sku = '01'): Entry {
  const item: ProfitSku = { sku, unit: 'шт', net: false, pair: [p, p] }
  const shop: PulseShop = { id, label: id, market: 'ozon', revision: '1', count: 1, lines: [],
    periods: ['2026-01-03/2026-01-03', '2026-01-04/2026-01-04'], suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, ready: true, cost: 500n, before: 3500n, after: 3500n }, points: [], outcomes }
}
function observation(day: number, actual: bigint, kind: Outcome['kind'] = 'ads'): Outcome {
  const date = '2026-01-0' + day
  return { period: date + '/' + date, kind, expected: 1000n, actual }
}
function run(...entries: Entry[]) {
  return learn311({ entries, shops: entries.map(e => e.shop), snapshot: null, goal: null })
}

const a = observation(1, 900n), b = observation(2, 700n), c = observation(3, 500n)
const input = [c, a, b, b]
const cards = run(entry(input))
check(input[0] === c && cards.every(r => r.group === 'Разбор' && r.store === 's' && r.sku === '01'),
  'Без мутации, с привязкой к магазину и SKU')
check(cards.find(r => r.title.includes('Ошибка прогноза'))?.amount === 300n, 'Средняя ошибка без дублей')
check(cards.some(r => r.title.includes('Систематическое завышение') && r.amount === 300n),
  'Три завышения при положительных результатах')
check(!cards.some(r => r.title.includes('Приостановить')), 'Завышение не равно снижению вклада')
check(cards.some(r => r.title.includes('Последовательная') && r.detail.includes('5,00 ₽ → 3,00 ₽')),
  'Поправка третьего периода использует только первые две ошибки')
check(run(entry([...input, observation(4, 900n)])).some(r => r.detail.includes('3,00 ₽ → 2,50 ₽')),
  'Расширяющееся окно и одинаковые проверочные периоды')

const losses = [observation(1, -40n), observation(2, -300n), observation(3, -50n)]
const negative = run(entry(losses))
check(negative.some(r => r.title.includes('Отрицательные') && r.amount === -300n), 'Худший факт со знаком')
check(negative.some(r => r.title.includes('Приостановить')), 'Три снижения подряд')
check(!run(entry([...losses, observation(4, 0n)])).some(r => r.title.includes('Приостановить')),
  'Нулевой результат прерывает серию')
const isolated = run(entry([losses[0], losses[1], observation(3, -50n, 'price')]),
  entry([losses[2]], 'другой'), entry([losses[2]], 's', '02'))
check(isolated.filter(r => r.title.includes('Недостаточно')).length === 4,
  'Не объединять магазины, SKU и виды действий')
check(run(entry([]))[0].status === 'hold', 'Пустая история')
check(run(entry([a, observation(1, -10n)]))[0].status === 'hold', 'Конфликт прогнозов одного периода')
const huge = 10n ** 25n
check(run(entry([observation(1, -huge, 'freight')]))[0].amount === huge + 1000n, 'Точные копейки')
