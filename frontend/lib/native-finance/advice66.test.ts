import { advice66 } from './advice66'
import type { Product66 } from './margin66'
import type { PulseShop } from './types'

const periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31']
const shop: PulseShop = { id: 'A', label: 'Пример', market: 'ozon', periods, revision: 'v',
  count: 1, suggestions: {}, lines: [] }
const item: Product66 = { sku: '042', period: periods[1], amount: 9999, qty: 2, sales: 15000,
  complete: true, detail: 'После удержаний', missing: [], refs: ['Лист 1, строка 5'] }

const [loss] = advice66(shop, item, 5100n)
if (loss.amount !== -201n || loss.store !== 'A' || loss.sku !== '042' ||
    !loss.detail.includes(item.refs[0]) || !loss.action.includes('1,01 ₽') ||
    !loss.action.includes('следующем') || !loss.action.includes('выкупов'))
  throw Error('Нужны источник, округление дефицита вверх и проверка на следующем периоде.')
const [plus] = advice66(shop, item, 4900n)
if (plus.amount !== 199n || !plus.action.includes('0,99 ₽') || !plus.detail.includes('не чистая прибыль'))
  throw Error('Запас на штуку нельзя завышать.')
if (advice66(shop, { ...item, amount: 10000 }, 5000n)[0].amount !== 0n)
  throw Error('Нулевой вклад не равен отсутствию данных.')

const [partial] = advice66(shop, { ...item, complete: false, missing: ['Доставка'] }, 5100n)
if (partial.amount !== null || !partial.detail.includes('99,99 ₽') || !partial.action.includes('Доставка'))
  throw Error('При неполном отчёте показываем только известный остаток.')
for (const change of [{ qty: 0 }, { qty: 1.5 }, { qty: null }, { sales: null }, { amount: null },
  { amount: Number.MAX_SAFE_INTEGER + 1 }, { period: periods[0] }, { complete: false }, { missing: ['Комиссия'] }]) {
  const [row] = advice66(shop, { ...item, ...change }, 5100n)
  if (row.status !== 'hold' || row.amount !== null) throw Error('Нет основания для совета по цене.')
}
for (const cost of [null, -1n])
  if (advice66(shop, item, cost)[0].amount !== null) throw Error('Нельзя подставлять нулевую себестоимость.')
