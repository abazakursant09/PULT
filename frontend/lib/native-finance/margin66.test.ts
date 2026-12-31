import { margin66, type Product66 } from './margin66'
import type { PulseShop } from './types'

const shop: PulseShop = { id: 'shop', market: 'ozon', label: 'Тест', revision: '1', count: 1,
  periods: ['2026-01'], lines: [], suggestions: {} }
const item: Product66 = { sku: '001', period: '2026-01', amount: 800, sales: 1000, qty: 3,
  complete: true, detail: 'После удержаний', missing: [], refs: ['Акт 1, строка 3'] }
const [profit, price, extra] = margin66(shop, item, 200n)
if (profit.store !== shop.id || profit.sku !== item.sku || profit.amount !== 200n ||
    !profit.detail.includes('20,00%') || !profit.detail.includes(item.refs[0])) throw Error('Вклад и доля продаж')
if (price.amount !== 267n || price.status !== 'model' || extra.amount !== 200n)
  throw Error('Цена округляется вверх, лимит считается на весь SKU')

const loss = margin66(shop, item, 300n)
if (loss[0].amount !== -100n || !loss[0].detail.includes('−10,00%') || loss[2].amount !== 0n)
  throw Error('Убыток не даёт запаса расходов')
const zero = margin66(shop, { ...item, amount: 0 }, 0n)
if (zero[0].amount !== 0n || zero[1].amount !== 334n || zero[2].amount !== 0n) throw Error('Явный ноль')
const huge = margin66(shop, item, 10n ** 22n)
if (huge[1].amount !== 10n ** 22n + 67n) throw Error('Точность больших сумм')

for (const change of [{ complete: false }, { missing: ['Комиссия'] }, { sales: null },
  { sales: 0 }, { qty: null }, { qty: 0 }, { qty: 1.5 }, { amount: null }, { amount: 1.1 }]) {
  const rows = margin66(shop, { ...item, ...change }, 200n)
  if (!rows.length || rows.some(r => r.status === 'model' || r.status === 'fact'))
    throw Error('Неполная база не подтверждает рентабельность и пороги')
}
const partial = margin66(shop, { ...item, complete: false, missing: ['Логистика'] }, 200n)
if (partial[0].amount !== 200n || !partial[0].action.includes('Логистика')) throw Error('Частичный расчёт')
if (margin66(shop, item, null)[0].amount !== 800n || margin66(shop, item, -1n).some(r => r.status === 'model'))
  throw Error('Неизвестная себестоимость не равна нулю')
if (margin66(shop, { ...item, amount: 1001 }, 200n).some(r => r.status === 'model'))
  throw Error('Не переносить компенсации в порог цены')
