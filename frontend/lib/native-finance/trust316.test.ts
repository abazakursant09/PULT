import { trust316 } from './trust316'
import type { Context, Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'

function sample(id = '01'): Entry {
  const p = { qty: 10, sales: 100000, fee: 10000, delivery: 7000, ads: 3000,
    other: 0, refunds: 0, previous: 0, current: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false,
    pair: [p, { ...p, delivery: 12000, ads: 6000 }] }
  const shop: PulseShop = { id, label: 'Магазин ' + id, market: 'ozon', count: 2, revision: '1',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'],
    lines: [], suggestions: {}, profitBasis: [item] }
  return { shop, row: { item, ready: true, before: 30000n, after: 22000n, cost: 5000n },
    points: [], outcomes: [] }
}

function run(shops: PulseShop[], entries: Entry[]) {
  const ctx: Context = { entries, shops, goal: null, snapshot: null }
  const rows = trust316(ctx)
  if (!rows.length || rows.some(r => r.group !== 'Разбор' || !r.store || !r.action || !r.detail ||
      (r.amount !== null && typeof r.amount !== 'bigint'))) throw Error('Неверная структура вывода.')
  return rows
}

function held(shop: PulseShop, entries: Entry[]) {
  const cards = run([shop], entries)
  if (cards.some(c => c.status !== 'hold' || c.amount !== null)) throw Error('Ложная готовность отчёта.')
  return cards[0]
}

const a = sample()
const b = sample('02')
const single = run([a.shop], [a])[0]
if (single.status !== 'fact' || single.amount !== 22000n || single.store !== '01') throw Error('Вклад магазина.')
held(a.shop, [])
held(a.shop, [a, a])
held(a.shop, [{ ...a, shop: { ...a.shop } }])
held(a.shop, [{ ...a, row: { ...a.row, item: { ...a.row.item } } }])
held(a.shop, [{ ...a, row: { ...a.row, ready: false } }])
held(a.shop, [{ ...a, row: { ...a.row, after: 22001n } }])
const cost = held(a.shop, [{ ...a, row: { ...a.row, cost: null } }])
if (cost.sku !== '001' || !cost.action.includes('себестоимость')) throw Error('Нет первого действия по SKU.')
const direct = sample()
direct.row.item.direct = true
held(direct.shop, [direct])
if (run([a.shop, a.shop], [a]).some(c => c.status === 'fact')) throw Error('Повтор магазина.')

const original = run([a.shop, b.shop], [a, b])
if (original.length !== 2 || original.some(c => c.status !== 'fact')) throw Error('Сопоставимые периоды.')
b.shop.periods[0] = '2026-01-25/2026-01-31'
const mixed = run([a.shop, b.shop], [a, b])
for (const shop of [a.shop, b.shop]) {
  const local = mixed.filter(c => c.store === shop.id)
  if (!local.some(c => c.status === 'hold' && c.action.includes('два периода')) ||
      !local.some(c => c.amount === 22000n) || local.some(c => c.amount === 44000n)) {
    throw Error('Разные базовые периоды нельзя объединять.')
  }
}

const empty = { ...a.shop, profitBasis: null }
if (!held(empty, []).action.includes('Начисления Ozon')) throw Error('Нужен источник Ozon.')
const partial = { ...empty, partial: { period: empty.periods[1], rows: [{
  sku: '007', realization: '100 ₽', realizationLabel: 'Продажи', missing: ['Сверьте выкупы.'],
}] } }
const gap = held(partial, [])
if (gap.sku !== '007' || gap.action !== 'Сверьте выкупы.') throw Error('Пропущена причина неполноты.')
const line = { key: 'delivery', title: 'Доставка', before: 7000, after: 12001,
  basis: ['matched', 7], ref: 'Лист 1, строка 8', times: 1, points: [] }
if (run([{ ...empty, lines: [line] }], [])[0].status !== 'check') throw Error('Строка не доказывает вклад.')
const conflict = sample()
conflict.shop.lines = [line]
if (!held(conflict.shop, [conflict]).action.includes(line.ref)) throw Error('Нет ссылки на расхождение.')
