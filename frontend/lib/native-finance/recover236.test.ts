import { recover } from './recover236'
import type { PulseShop, ProfitPeriod } from './types'
import type { Row236 } from './types236'

const period: ProfitPeriod = {
  qty: 2, sales: 2000, refunds: 0, fee: 0, delivery: 100, ads: 100,
  other: 0, previous: 0, current: 0,
}
const row: Row236 = {
  item: { sku: '001', unit: 'шт', net: true, pair: [period, { ...period, ads: 400, delivery: 200 }] },
  ready: true, before: 300n, after: -100n, cost: 750n,
}
const shop: PulseShop = {
  id: 'test', label: 'Тест', market: 'ozon', count: 2, revision: '1',
  periods: ['1', '2'], lines: [], suggestions: {}, profitBasis: [row.item],
}

const actions = recover(shop, [row, row])
const [action] = actions
if (actions.length !== 1 || action.amount !== 300 || action.priority !== 1 ||
    !action.title.includes('001') || !action.title.includes('ozon') ||
    !action.detail.includes('рекламу') || ![1, 3, 4, 7].includes(action.tab)) {
  throw new Error('Нужна одна рекомендация с лучшим эффектом по артикулу')
}

if (recover(shop, [
  { ...row, ready: false }, { ...row, cost: null },
  { ...row, item: { ...row.item, direct: true } },
  { ...row, item: { ...row.item, sku: 'другой' } },
]).length) throw new Error('Нельзя оценивать неподходящие строки')

const review = recover(shop, [{ ...row, item: { ...row.item, pair: [period, period] } }])
if (review.length !== 1 || review[0].amount !== null) throw new Error('Нет модели для оценки суммы')

const price = recover(shop, [{ ...row, item: {
  ...row.item, pair: [period, { ...period, sales: 1500 }],
} }])
if (price[0]?.amount !== 500) throw new Error('Неверный эффект восстановления цены')
