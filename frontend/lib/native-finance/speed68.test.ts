import type { Item68 } from './input68'
import { speed68 } from './speed68'

const item: Item68 = { store: 'A', sku: '001', market: 'ozon', group: null, period: '2026-05',
  stock: 100, incoming: 50, qty: 2, cost: 5000n, net: 1500n, sales: 13000n, ads: null,
  previous: null, missing: [], days: 15 }
const [fast, slow, loss, zero] = speed68([item, { ...item, days: 60 },
  { ...item, days: 60, net: -1500n }, { ...item, net: 0n }])
if (fast.store !== item.store || fast.sku !== item.sku || fast.status !== 'model' ||
    fast.amount !== 30n || !fast.title.includes('0,30 ₽') || !fast.detail.includes('2,00'))
  throw Error('Два оборота: 15 ₽ вклада на 100 ₽ закупки дают 30 копеек на рубль')
if (slow.amount !== 8n || loss.amount !== -8n || zero.amount !== 0n)
  throw Error('Половина оборота, симметричное округление и ноль')
const huge = 10n ** 25n
if (speed68([{ ...item, days: 7, qty: 1, cost: huge, net: huge * 2n }])[0].amount !== 857n)
  throw Error('Не округлять обороты до расчёта вклада')
for (const change of [{ days: null }, { days: 0 }, { days: 1.5 }, { days: -1 },
  { qty: 0 }, { qty: null }, { qty: 1.2 }, { cost: null }, { cost: 0n }, { cost: -1n },
  { net: null }, { missing: ['Комиссия'] }]) {
  const [row] = speed68([{ ...item, ...change }])
  if (row.amount !== null || row.status !== 'hold') throw Error('Недостаточная база для расчёта')
}
