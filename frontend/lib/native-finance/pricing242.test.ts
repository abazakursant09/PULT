import { pricing242 } from './pricing242'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Entry, Point } from './types250'

const periods = ['01', '02', '03', '04'].map(d => '2026-05-' + d + '/2026-05-' + d)
const old: ProfitPeriod = { qty: 10, sales: 12000, fee: 1200, delivery: 1000, ads: 500,
  other: 0, previous: 0, current: 0, refunds: 0 }
const now = { ...old, sales: 10000, fee: 1000 }
const item: ProfitSku = { sku: '001', unit: 'шт', pair: [old, now], net: false }
const shop: PulseShop = { id: 'A', market: 'ozon', label: 'Тест', count: 2, revision: '1',
  periods: periods.slice(2), lines: [], suggestions: {}, profitBasis: [item] }
const points: Point[] = [
  { ...old, qty: 8, sales: 8000, fee: 800, contribution: 1700n },
  { ...old, qty: 9, sales: 9900, fee: 990, contribution: 2910n },
  { ...old, contribution: 4300n }, { ...now, contribution: 2500n },
].map((p, i) => ({ ...p, period: periods[i], cost: 500n }))
const entry: Entry = { shop, points,
  row: { item, cost: 500n, ready: true, before: 4300n, after: 2500n },
  outcomes: [{ kind: 'price', period: periods[3], expected: 500n, actual: -1800n },
    { kind: 'ads', period: periods[3], expected: 100n, actual: 100n }] }
function run(patch: Partial<Entry> = {}) {
  return pricing242({ shops: [shop], entries: [{ ...entry, ...patch }], snapshot: null, goal: null })
}
const cards = run()
function card(title: string, list = cards) {
  const found = list.find(c => c.title.includes(title))
  if (!found || !found.action || found.sku !== '001' || found.store !== 'A') throw new Error(title)
  return found
}
const elasticity = card('эластичность')
if (elasticity.status !== 'fact' || !elasticity.detail.includes('не доказательство') ||
    card('эластичность', run({ points: points.slice(1) })).status !== 'hold' ||
    card('эластичность', run({ points: [{ ...points[0], refunds: -10 }, ...points.slice(1)] })).status !== 'hold') {
  throw new Error('Нужны три сопоставимых изменения цены без возвратов.')
}
const floor = card('Минимальная цена')
if (!floor.detail.includes('7,23 ₽') || !floor.action.includes('12,00 ₽')) throw new Error('Минимум и цель')
const scenarios = card('разном объёме')
if (!scenarios.detail.includes('9 / 10 / 11') || !scenarios.detail.includes('+18,00 ₽') ||
    !scenarios.detail.includes('10,50 ₽') || !scenarios.detail.includes('11,00 ₽')) throw new Error('Риск объёма')
const promo = card('скидку')
if (promo.status !== 'check' || promo.amount !== null || !promo.detail.includes('2,77 ₽')) throw new Error('Запас без компенсации')
if (!scenarios.action.includes('1 из 1') || card('разном объёме', run({ outcomes: [] })).action.includes('снижался')) {
  throw new Error('Предупреждение только по фактическим изменениям цены')
}
const evidence = { sku: item.sku, period: periods[3], status: 'verified' as const, refs: ['Акт'], action: '',
  parts: (['seller', 'market'] as const).map(key => ({ key, label: key, accrued: '3,00 ₽',
    reversed: '1,00 ₽', net: '2,00 ₽', refs: ['Строка ' + key] })) }
const linked = { ...shop, skuDiscountEffect: [evidence] }
const funded = card('скидку', run({ shop: linked }))
if (funded.status !== 'fact' || !funded.detail.includes('Продавец: 2,00 ₽') ||
    !funded.detail.includes('Площадка: 2,00 ₽') || funded.amount !== null) throw new Error('Разбивка после сторно')
for (const change of [{ sku: '002' }, { period: periods[2] }, { parts: evidence.parts.slice(1) }]) {
  const wrong = { ...shop, skuDiscountEffect: [{ ...evidence, ...change }] }
  if (card('скидку', run({ shop: wrong })).status === 'fact') throw new Error('Чужая или неполная разбивка')
}
const rollback = card('откат')
if (!rollback.detail.includes('от 7 ед.') || !rollback.detail.includes('снижение: 3') ||
    !rollback.action.includes('25,00 ₽')) throw new Error('Порог сохранения вклада')
const fact = card('после изменения')
if (fact.amount !== -1800n || !fact.action.includes('Приостановите') ||
    card('после изменения', run({ outcomes: entry.outcomes.slice(1) })).status !== 'hold') {
  throw new Error('Сверяйте только результат изменения цены.')
}
for (const row of [{ ...entry.row, cost: null }, { ...entry.row, after: 2499n },
  { ...entry.row, item: { ...item, direct: true } }, { ...entry.row, item: { ...item, net: true } }]) {
  if (run({ row }).some(c => c.status !== 'hold')) throw new Error('Недостаточно подтверждений.')
}
