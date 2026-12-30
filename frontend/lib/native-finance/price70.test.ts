import type { Row70 } from './input70'
import { price70 } from './price70'

const prev = { period: '2026-04-01/2026-04-30', qty: 3, sales: 3000n, net: 900n,
  ads: null, forecast: null }
const row: Row70 = { store: 'A', market: 'ozon', sku: '001', period: '2026-05-01/2026-05-30',
  qty: 3, sales: 2801n, net: 701n, previous: 900n, cost: 500n, ads: null, missing: [],
  past: [{ ...prev, period: '2026-03-01/2026-03-30', sales: 3300n }, prev] }
const get = (patch: Partial<Row70>) => price70([{ ...row, ...patch }])[0]
const p = get({})
if (p.store !== 'A' || p.sku !== '001' || p.amount !== -199n || p.status !== 'check' ||
    !['11,00 ₽', '10,00 ₽', '9,34 ₽', '3 шт.', '7,01 ₽'].every(s => p.detail.includes(s)) ||
    !p.action.includes('не доказывает скидку')) throw Error('История и границы вывода о цене')
if (!get({ qty: 2, sales: 2000n, net: 600n }).action.includes('остатков'))
  throw Error('Сокращение объёма при той же цене')
if (!get({ sales: 3000n, net: -100n }).action.includes('удержания'))
  throw Error('Расходы на единицу')
if (get({ net: 0n }).amount !== -900n) throw Error('Нулевой вклад известен')
for (const patch of [{ past: [] }, { past: [prev, prev] }, { qty: 0 }, { qty: null },
  { sales: null }, { net: null }, { past: [{ ...prev, qty: 0 }] }]) {
  const r = get(patch)
  if (r.status !== 'hold' || r.amount !== null) throw Error('Нет базы сравнения')
}
if (price70([]).length) throw Error('Пустой ввод')
