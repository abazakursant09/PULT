import { verify68 } from './verify68'
import type { Item68, Saved68 } from './input68'

const plan: Saved68 = { store: 'А', sku: '001', period: '2024-02-27/2024-02-29',
  cost: 1000n, units: 2, spend: 2000n, gain: 501n }
const item: Item68 = { store: 'А', sku: '001', period: '2024-03-01/2024-03-03',
  cost: 1000n, qty: 2, net: 400n, previous: 999n, missing: [], sales: 3000n, ads: 100n,
  market: 'ozon', group: null, stock: null, incoming: null, days: null }
const result = verify68([item, { ...item, store: 'Б' }, { ...item, period: plan.period }], [plan, { ...plan }])
const fact = result[0]
if (result.length !== 1 || fact.status !== 'fact' || fact.amount !== -101n ||
    fact.store !== 'А' || fact.sku !== '001' ||
    !['5,01', '4,00', '−1,01', 'не эффект закупки'].every(s => fact.detail.includes(s)))
  throw Error('Отклонение вклада от плана без повтора, вычитания расходов или приписывания эффекта.')

function held(rows: Item68[], saved = [plan]) {
  const checks = verify68(rows, saved)
  if (checks.length !== 1 || checks[0].status !== 'hold' || checks[0].amount !== null || !checks[0].action)
    throw Error('Без однозначного совпадения нельзя подтверждать результат.')
}
held([])
held([item, item])
held([item, { ...item, cost: 900n }])
held([item], [plan, { ...plan, gain: 0n }])
held([item], [{ ...plan, period: '2024-02-27/2024-02-30' }])
held([item], [{ ...plan, spend: 1000n }])
for (const change of [{ store: 'Б' }, { sku: '1' }, { qty: 1 }, { qty: null }, { cost: null },
  { cost: 999n }, { net: null }, { missing: ['Комиссия'] }, { period: '2024-02-29/2024-03-02' },
  { period: '2024-03-02/2024-03-04' }, { period: '2024-03-01/2024-03-04' },
  { period: '2024-02-30/2024-03-03' }]) held([{ ...item, ...change }])

if (verify68([item], []).length || verify68([{ ...item, net: 0n }], [plan])[0].amount !== -501n ||
    verify68([{ ...item, net: 10n ** 22n }], [{ ...plan, gain: 10n ** 22n - 1n }])[0].amount !== 1n)
  throw Error('Пустой план, подтверждённый ноль и точность копеек.')
