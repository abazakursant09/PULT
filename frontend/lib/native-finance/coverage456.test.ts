import { coverage456 } from './coverage456'
import type { PulseShop, ProfitSku } from './types'
import type { Entry } from './types250'

const p = { qty: 2, sales: 500, refunds: 0, fee: 30, delivery: 40, ads: 0, other: 0, previous: 0, current: 0 }
const item: ProfitSku = { sku: '001', unit: 'шт.', net: false, pair: [p, p] }
const shop: PulseShop = { id: 'А', label: 'Тест', market: 'ozon', count: 2, revision: '1',
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], lines: [], suggestions: {}, profitBasis: [item] }
const entry: Entry = { shop, points: [], outcomes: [],
  row: { item, ready: true, before: 430n, after: 430n, cost: 0n } }
function run(source: PulseShop, entries: Entry[] = [entry]) {
  return coverage456({ shops: [source], entries, snapshot: null, goal: null })[0]
}

const ready = run(shop)
if (ready.store !== shop.id || ready.status !== 'fact' || ready.amount !== null ||
    !ready.detail.includes('1 из 1') || !ready.detail.includes('не подтверждена')) throw Error('Границы покрытия')
const missing = run(shop, [{ ...entry, row: { ...entry.row, cost: null } }])
if (missing.status !== 'hold' || !missing.action.includes('накладную')) throw Error('Нужна себестоимость')
const part = { sku: '001', realization: '5', realizationLabel: 'Продажи', missing: ['Акт логистики'] }
const partial = run({ ...shop, partial: { period: shop.periods[1], rows: [part, part, { ...part, sku: '1' }] } })
if (!partial.detail.includes('0 из 2') || !partial.action.includes('Акт логистики')) throw Error('Частичные SKU')
const direct = run({ ...shop, profitBasis: [{ ...item, direct: true }] }, [])
if (!direct.detail.includes('прямые начисления') || direct.status !== 'hold') throw Error('Прямые начисления')
const ym = { ...shop, market: 'yandex', profitBasis: [], forms: { [shop.periods[0]]: ['Заказы ЯМ'] } }
if (!run(ym, []).action.includes('О платежах')) throw Error('Форма ЯМ')
if (!run({ ...shop, market: 'wildberries', profitBasis: [] }, []).action.includes('Сводка WB')) throw Error('Форма WB')
if (!run(shop, []).action.includes('Начисления Ozon')) throw Error('Форма Ozon')
for (const blocked of [
  run(shop, [entry, entry]), run({ ...shop, profitBasis: [item, item] }),
  run({ ...shop, id: 'Б' }), run({ ...shop, profitBasis: [{ ...item }] }),
  run({ ...shop, periods: [shop.periods[0], shop.periods[0]] }),
]) {
  if (blocked.status !== 'hold' || !blocked.detail.includes('0 из 1')) throw Error('Недостоверная связь')
}
