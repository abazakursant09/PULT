import { sku65 } from './sku65'
import type { ProfitSku, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const p = { qty: 2, sales: 10000, fee: 500, delivery: 300, ads: 101, other: 0, refunds: 0, previous: 0, current: 0 }
const direct: ProfitSku = { sku: '001', unit: 'ед. отчёта', net: false, direct: true, pair: [p, p] }
const line = { key: 'delivery', title: 'Доставка', ref: 'Файл 1, строка 4', before: 300, after: 300,
  basis: [], points: [], times: 1 }
const shop: PulseShop = { id: 'A', label: 'Пример', market: 'ozon', periods, revision: 'v', count: 1,
  suggestions: {}, lines: [line], profitBasis: [direct] }
function run(...shops: PulseShop[]) {
  return sku65({ shops, entries: [], snapshot: null, goal: null })
}
const net = { ...p, fee: 0, refunds: -2000, current: 1, other: 50 }
const item: ProfitSku = { sku: '002', unit: 'шт', net: true, pair: [{ ...net, current: 0, previous: 1 }, net] }
const [one, two] = run(shop, { ...shop, id: 'B', profitBasis: [item] })
if (one.amount !== 9099n || one.sku !== '001' || one.store !== 'A' ||
    ![line.ref, 'не прибыль', 'прямые начисления'].every(s => one.detail.includes(s)))
  throw new Error('Прямые строки без расчёта себестоимости')
if (two.amount !== 7549n || !two.detail.includes('комиссия уже учтена'))
  throw new Error('Возврат и комиссия должны учитываться ровно один раз')
const many = run({ ...shop, lines: [], profitBasis: [direct, { ...direct, sku: '003' }] })
if (many.length !== 2 || many[1].amount !== 9099n) throw new Error('Нужны все SKU')
for (const rows of [run({ ...shop, lines: [{ ...line, before: 301 }] }),
  run({ ...shop, profitBasis: [{ ...direct, net: true }] }),
  run({ ...shop, profitBasis: [direct, direct] })]) {
  if (!rows.length || rows.some(r => r.status !== 'hold' || r.amount !== null))
    throw new Error('Конфликт контрольной суммы или строк')
}
const partial = { period: periods[1], rows: [{ sku: '004', realization: '100,00 ₽',
  realizationLabel: 'Продажи', missing: ['Расходы на доставку'], refs: ['Лист 2, строка 5'] }] }
const [gap] = run({ ...shop, profitBasis: null, partial })
if (gap.amount !== null || gap.sku !== '004' || !gap.detail.includes('доставку') || !gap.detail.includes('Лист 2'))
  throw new Error('Частичные продажи не являются остатком')
