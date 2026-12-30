import { allocate81, scale81 } from './scale81'
import type { Row81 } from './native81'

const options = ['Озон', 'ВБ', 'ЯМ'].flatMap(store =>
  Array.from({ length: 50 }, (_, i) => ({ store, sku: String(i), cost: 100 + i, gain: 10 + i, limit: 2 })))
const picks = allocate81(options, 40000)
let spent = 0
for (const pick of picks) {
  const o = options.find(x => x.store === pick.store && x.sku === pick.sku)
  if (!o || !Number.isInteger(pick.qty) || pick.qty < 1 || pick.qty > o.limit) throw Error('Лимит SKU')
  spent += o.cost * pick.qty
}
if (spent > 40000 || picks.length < 100 || new Set(picks.map(p => p.store)).size !== 3 ||
    new Set(picks.map(p => JSON.stringify([p.store, p.sku]))).size !== picks.length)
  throw Error('Один бюджет на три площадки, без повторов')
if (allocate81([...options, { ...options[0] }], 40000).length ||
    allocate81(options, 0).length || allocate81(options, 1.5).length ||
    allocate81([{ ...options[0], gain: -1 }], 500).length) throw Error('Отказ при дублях и неверных условиях')
const a = { ...options[0], cost: 6, gain: 10 }
const b = { ...options[1], cost: 5, gain: 8 }
const best = allocate81([a, b], 10)
if (best.length !== 1 || best[0].sku !== b.sku || best[0].qty !== 2) throw Error('Проверка целых партий')

const row: Row81 = { sku: '001', period: '2026-07-01/2026-07-31', barcode: '123', pack: 1,
  name: 'Пример', qty: 2, sales: 100, net: -10, ads: 0, logistics: 110, refunds: 0,
  stock: 0, refs: ['Файл 1, лист 1, строка 4'], missing: [] }
const partial = { ...row, sku: '002', stock: null, missing: ['Остатки'] }
const [one, two] = scale81([row, partial, { ...row, period: '2026-08-01/2026-08-31' }], 'А')
if (one.store !== 'А' || one.status !== 'check' || one.amount !== null ||
    !['1 из 2 SKU', 'Реклама: 2/2', 'Остатки: 1/2', 'Начисления: 2/2', 'не прибыль'].every(s => one.detail.includes(s)) ||
    !one.detail.endsWith(' Источник: ' + row.refs[0]) || two.status !== 'fact' || two.amount !== null)
  throw Error('Покрытие по периодам, ноль не пропуск и начисления не прибыль')
if (scale81([row, row], 'А')[0].status !== 'hold') throw Error('Повтор SKU в периоде')
