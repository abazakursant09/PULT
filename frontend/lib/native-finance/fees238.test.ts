import { fees } from './fees238'
import type { PulseShop, ProfitPeriod, ProfitSku } from './types'
import type { Row236 } from './types236'

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка сравнения доли комиссии.')
}

const before: ProfitPeriod = { sales: 10000, fee: 1000, refunds: 0, delivery: 0, ads: 0,
  other: 0, qty: 2, previous: 0, current: 0 }
const after = { ...before, sales: 5000, fee: 600 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [before, after] }
const shop: PulseShop = { id: 'A', label: 'Пример', market: 'ozon', count: 1, revision: '1',
  periods: ['2024-01-01/2024-01-31', '2024-02-01/2024-02-29'],
  profitBasis: [item], lines: [], suggestions: {} }
const row: Row236 = { item, ready: true, before: 0n, after: 0n, cost: 0n }
function run(candidate: ProfitSku) {
  return fees({ ...shop, profitBasis: [candidate] }, [{ ...row, item: candidate }])
}

// Commission fell in absolute terms, but 12% vs 10% costs 100 kopecks at current sales.
const [finding] = fees(shop, [row])
check(finding.amount === 100 && finding.kind === 'fees' && finding.level === 'change')
check(finding.id === JSON.stringify(['A', 'fees', '001']) && finding.ref.includes('001'))
check(!run({ ...item, pair: [before, { ...after, sales: 20000, fee: 2000 }] }).length)
check(!run({ ...item, pair: [before, { ...after, fee: 499 }] }).length)
check(run({ ...item, pair: [{ ...before, sales: 2, fee: 1 }, { ...after, sales: 1, fee: 1 }] })[0].amount === 1)
const large = { ...before, sales: Number.MAX_SAFE_INTEGER, fee: Number.MAX_SAFE_INTEGER - 2 }
check(run({ ...item, pair: [large, { ...large, fee: large.fee + 1 }] })[0].amount === 1)

for (const changes of [{ net: true }, { direct: true }, { sku: '' }, { unit: '' }]) {
  check(!run({ ...item, ...changes }).length)
}
for (const changes of [{ sales: 0 }, { sales: Infinity }, { fee: -1 }, { fee: 1.5 },
  { fee: Number.MAX_SAFE_INTEGER + 1 }, { refunds: -1 }, { refunds: 1 }]) {
  check(!run({ ...item, pair: [{ ...before, ...changes }, after] }).length)
  check(!run({ ...item, pair: [before, { ...after, ...changes }] }).length)
}
check(!fees(shop, [{ ...row, ready: false }]).length)
check(!fees(shop, [row, row]).length)
check(!fees(shop, [{ ...row, item: { ...item } }]).length)
check(!fees({ ...shop, profitBasis: [item, { ...item, unit: 'кг' }] }, [row]).length)
check(!fees({ ...shop, periods: [shop.periods[0], shop.periods[0]] }, [row]).length)
