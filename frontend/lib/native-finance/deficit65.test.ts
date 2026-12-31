import { deficit65 } from './deficit65'
import type { ProfitSku, PulseShop } from './types'
import type { Context } from './types250'

function sample(direct = false): Context {
  const p = { qty: 2, sales: 1000, refunds: 0, delivery: 200, fee: 100,
    ads: 100, other: 0, current: 0, previous: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, direct,
    pair: [p, { ...p, delivery: direct ? 850 : 200 }] }
  const shop: PulseShop = { id: 'S', label: 'Тест', market: 'ozon', revision: '1',
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
    count: 2, lines: [], suggestions: {}, profitBasis: [item] }
  return { shops: [shop], snapshot: null, goal: null, entries: direct ? [] : [{
    shop, row: { item, ready: true, before: -400n, after: -200n, cost: 400n },
    points: [], outcomes: [],
  }] }
}

const current = sample()
const [loss] = deficit65(current)
if (loss.status !== 'fact' || loss.amount !== -200n || loss.store !== 'S' || loss.sku !== '001' ||
    !loss.detail.includes('8,00') || !loss.action.includes('закупочную')) {
  throw Error('Отрицательный вклад остаётся отрицательным даже при улучшении')
}
const row = current.entries[0].row
row.before = 500n
row.cost = 200n
row.after = 200n
if (deficit65(current).length) throw Error('Снижение положительного вклада не убыток')
row.after = 0n
row.cost = 300n
if (deficit65(current).length) throw Error('Нулевой вклад')
row.after = -1n
if (deficit65(current)[0].amount !== null) throw Error('Несверенный вклад')

const direct = sample(true)
const [short] = deficit65(direct)
if (short.status !== 'check' || short.amount !== -50n || !short.title.includes('до себестоимости') ||
    !short.detail.includes('8,50') || !short.action.includes('тариф')) throw Error('Прямые расходы без entries')
const item = direct.shops[0].profitBasis![0]
item.pair[1].other = -50
if (deficit65(direct).length) throw Error('Сторно должно уменьшать расход')
item.pair[1].other = 0
direct.shops[0].profitBasis!.push(item)
const duplicates = deficit65(direct)
if (duplicates.length !== 1 || duplicates[0].amount !== null) throw Error('Повтор SKU')
