import { delivery282 } from './delivery282'
import type { Context, Entry, Point } from './types250'
import type { PulseShop } from './types'

const a: Point = { period: '2026-01-01/2026-01-07', qty: 3, delivery: 100, sales: 5000,
  refunds: 0, fee: 0, ads: 0, other: 0, contribution: 500n, cost: 200n }
const b: Point = { ...a, period: '2026-01-08/2026-01-14', qty: 5, delivery: 203,
  contribution: 101n, refunds: -8000 }
const base: PulseShop = { id: 's1', market: 'ozon', label: 'Тест', revision: '1', count: 2,
  periods: [a.period, b.period], lines: [], suggestions: {} }
const item = { sku: 'A', order: '001', ref: 'Строка 5', amount: 8000, fees: { reverse: 25, net: 150 } }
const shop = { ...base, returns219: { items: [item], omitted: 0 } }
function entry(sku: string, current = b, previous = a, store: PulseShop = shop): Entry {
  const pair = (p: Point) => ({ ...p, previous: 0, current: 0 })
  return { shop: store, points: [previous, current], outcomes: [], row: {
    item: { sku, unit: 'шт.', net: false, pair: [pair(previous), pair(current)] },
    ready: true, before: previous.contribution, after: current.contribution, cost: current.cost,
  } }
}
function run(...entries: Entry[]) {
  const ctx: Context = { entries, shops: [entries[0].shop], snapshot: null, goal: null }
  return delivery282(ctx)
}
const lines = run(entry('B', { ...b, qty: 30, delivery: 1000 }), entry('A'))
if (lines.some(x => x.group !== 'Разбор' || x.store !== base.id || !x.sku)) throw Error('Область разбора')
const find = (start: string) => lines.find(x => x.sku === 'A' && x.title.startsWith(start))
if (find('Доставка на')?.amount !== 41n) throw Error('Средняя доставка')
const change = find('Изменение')
if (change?.amount !== 103n || !change.detail.includes('0,67 ₽') || !change.detail.includes('0,36 ₽')) {
  throw Error('Объём и ставка должны дать точную разницу')
}
if (find('Обратная')?.amount !== 25n) throw Error('Стоимость товара не относится к обратному рейсу')
if (lines.find(x => x.sku === 'B' && x.title.startsWith('Обратная'))?.status !== 'hold') {
  throw Error('Нет доказательства обратной доставки')
}
if (find('Порог')?.amount !== 60n || find('Порог')?.status !== 'model') throw Error('Порог без округления вверх')
if (lines[0].status !== 'check' || lines[0].sku !== 'A' || lines[0].amount !== 36n) {
  throw Error('Рост объёма не должен определять приоритет')
}
const repeated = { ...base, returns219: { items: [item, item] } }
const blocked = run(entry('A', { ...b, cost: null }, { ...a, qty: 0 }, repeated))
if (blocked.filter(x => x.status === 'hold' && x.amount === null).length !== 3) {
  throw Error('Повтор заказа, нулевой прошлый объём или неизвестная себестоимость')
}
if (run(entry('A', { ...b, qty: 0 })).some(x => x.title.startsWith('Доставка на') && x.amount !== null)) {
  throw Error('Деление на нулевой объём')
}
if (!run(entry('A', { ...b, contribution: -204n })).some(x => x.title.startsWith('Порог') && x.amount === null)) {
  throw Error('Отрицательный порог недостижим')
}
