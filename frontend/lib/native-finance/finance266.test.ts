import { finance266 } from './finance266'
import type { Entry, Point } from './types250'
import type { ProfitSku, PulseShop } from './types'

const x = { qty: 10, sales: 100000, fee: 10000, delivery: 7000, ads: 3000, other: 0,
  refunds: 0, previous: 0, current: 0 }
const y = { ...x, sales: 120000, fee: 15000, delivery: 9000 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [x, y] }
const shop: PulseShop = {
  id: 'shop', label: 'Тест', market: 'ozon', revision: '1', count: 2, suggestions: {},
  periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], profitBasis: [item],
  lines: [{ key: 'delivery', title: 'Логистика', ref: 'Акт 7', before: 800, after: 800,
    times: 2, benchmark: 0, basis: [], points: [] }],
}
const row = { item, before: 30000n, after: 43000n, ready: true, cost: 5000n }
const points: Point[] = [x, y].map((p, i) => ({
  ...p, period: shop.periods[i], contribution: i ? row.after : row.before, cost: row.cost,
}))
function run(patch: Partial<Entry> = {}) {
  return finance266({ shops: [shop], snapshot: null, goal: null,
    entries: [{ shop, row, points, outcomes: [], ...patch }] })
}
const cards = run()
function card(title: string, source = cards) {
  const found = source.find(c => c.title.startsWith(title))
  if (!found) throw Error('Нет карточки: ' + title)
  return found
}
if (cards.some(c => c.group !== 'Разбор' || c.store !== shop.id || !c.action ||
    (c.amount !== null && typeof c.amount !== 'bigint'))) throw Error('Формат разбора')
const change = card('Вклад по SKU')
if (change.sku !== '001' || change.amount !== 13000n || !change.detail.includes('430,00 ₽')) throw Error('Вклад')
const repeated = card('Повтор суммы')
if (repeated.status !== 'check' || repeated.amount !== null || !repeated.detail.includes('ID') ||
    !card('Повторяющиеся').detail.includes('Акт 7')) throw Error('Повтор не является доказательством')
const bridge = card('Сверка изменения')
if (bridge.amount !== 0n || bridge.status !== 'fact' || !bridge.detail.includes('−50,00 ₽')) throw Error('Баланс')
const mismatch = card('Сверка изменения', run({ row: { ...row, after: 43001n } }))
if (mismatch.status !== 'check' || mismatch.amount !== 1n) throw Error('Независимая сверка до копейки')
if (card('Сверка изменения', run({ points: [] })).status !== 'model') throw Error('Неизвестная закупочная цена')
const fee = card('Разница по комиссии')
if (fee.amount !== 5000n || !fee.detail.includes('+30,00 ₽')) throw Error('Сумма и доля комиссии')
if (!card('Доля расходов').detail.includes('20,00% → 22,50%')) throw Error('Доля расходов')
if (run({ row: { ...row, item: { ...item, net: true } } }).some(c => c.title === fee.title)) {
  throw Error('Нельзя повторно учитывать комиссию')
}
if (card('Вклад по SKU', run({ row: { ...row, cost: null } })).status !== 'hold') throw Error('Нет себестоимости')
