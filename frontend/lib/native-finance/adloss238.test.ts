import { adloss } from './adloss238'
import type { PulseShop, ProfitSku } from './types'
import type { Row236 } from './types236'

const period = { qty: 2, sales: 2000, refunds: 0, fee: 0, delivery: 100,
  ads: 100, other: 0, previous: 0, current: 0 }
const item: ProfitSku = {
  sku: '001', unit: 'шт', net: true, pair: [period, { ...period, ads: 351 }],
}
const shop: PulseShop = {
  id: 'test', label: 'Тест', market: 'ozon', count: 2, revision: '1',
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
  lines: [], suggestions: {}, profitBasis: [item],
}
const row: Row236 = { item, ready: true, before: 300n, after: 200n, cost: 750n }
const results = adloss(shop, [row, row])
const [finding] = results
if (results.length !== 1 || finding.level !== 'change' || finding.kind !== 'adloss' ||
    finding.amount !== 251 || finding.sku !== '001' || !finding.detail.includes('2,51') ||
    !finding.detail.includes('3,00') || !finding.detail.includes('2,00') ||
    !finding.ref.includes(shop.periods[0])) {
  throw new Error('Нужно одно измеренное изменение расходов с динамикой вклада')
}
if (adloss(shop, [{ ...row, after: row.before }]).length !== 1) {
  throw new Error('Пропущен рост расходов при неизменном вкладе')
}
if (adloss(shop, [
  { ...row, after: 301n }, { ...row, cost: null }, { ...row, ready: false },
  { ...row, item: { ...item } },
]).length) throw new Error('Нельзя использовать неподтверждённые данные или растущий вклад')

for (const ads of [0, 100, 100.5]) {
  const other: ProfitSku = { ...item, pair: [period, { ...period, ads }] }
  if (adloss({ ...shop, profitBasis: [other] }, [{ ...row, item: other }]).length) {
    throw new Error('Не подтверждён рост расходов в целых копейках')
  }
}
