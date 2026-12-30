import { owner159 } from './owner159'
import type { Shop82 } from './economy82'

const periods = ['2026-04-01/2026-04-30', '2026-05-01/2026-05-31']
const row = { sku: '001', period: periods[1], pack: 2, barcode: '0101', name: null, net: 7000,
  sales: null, qty: null, logistics: null, ads: null, refunds: null, stock: null, missing: [], refs: ['Начисления'] }
const shop: Shop82 = { id: 'A', market: 'ozon', label: 'А', revision: '1', count: 2, periods,
  lines: [], suggestions: {}, native81: [row] }
const item = { sku: row.sku, period: row.period, amount: 7000, sales: 10000, qty: 3, ads: 500, freight: 800,
  complete: true, missing: [], refs: ['Продажи'], snapshot69: { date: '2026-05-31', stock: 0, refs: ['Склад'] } }
const p = { sales: 10000, qty: 3, fee: 1000, ads: 500, delivery: 800, other: 700, refunds: 0, current: 0, previous: 0 }
const product = { sku: row.sku, unit: 'шт', net: false, pair: [p, p] as [typeof p, typeof p] }
const full = { ...shop, items66: [item], profitBasis: [product] }
const enriched = owner159(full).native81![0]
if (enriched.stock !== 0 || enriched.qty !== 3 || enriched.sales !== 10000 || enriched.commission !== 1000 ||
    enriched.ads !== 500 || enriched.logistics !== 800 || enriched.refunds !== 0 ||
    enriched.other != null || !enriched.refs.includes('Склад') || row.qty !== null || row.refs.length !== 1)
  throw Error('Сверка начислений, явный ноль и неизменность входа')
function fromItems(...items66: object[]) {
  const input = { ...shop, items66 }
  return owner159(input).native81![0]
}
for (const change of [{ pack: 1 }, { barcode: '101' }, { store: 'B' }, { sku: '1' }, { period: periods[0] },
  { amount: 7001 }, { complete: false }, { refs: [] }, { hasReturns: true }, { qty: null }]) {
  if (fromItems({ ...item, ...change }).qty !== null) throw Error('Недостаточно подтверждений количества')
}
if (fromItems(item, item).sales !== null ||
    fromItems({ ...item, snapshot69: { ...item.snapshot69, date: '2026-05-30' } }).stock !== null)
  throw Error('Повтор или остаток на другую дату')
for (const change of [{ direct: true }, { net: true }, { pair: [p, { ...p, fee: 999 }] as typeof product.pair }]) {
  if (owner159({ ...shop, profitBasis: [{ ...product, ...change }] }).native81![0].commission != null)
    throw Error('Нельзя выводить комиссию по разнице или из неполной базы')
}
const conflict = owner159({ ...full, native81: [{ ...row, ads: 777 }] }).native81![0]
if (conflict.ads !== 777 || conflict.qty !== null) throw Error('Не заменять расход при конфликте')
