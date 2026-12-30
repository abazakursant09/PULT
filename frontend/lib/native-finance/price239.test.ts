import { price } from './price239'
import type { ProfitPeriod } from './types'
import type { Row236 } from './types236'

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка расчёта минимальной цены.')
}

const base: ProfitPeriod = { sales: 2000, qty: 2, fee: 200, delivery: 100, ads: 0, other: 0,
  refunds: 0, previous: 0, current: 0 }
const now = { ...base, sales: 3000, qty: 3, fee: 300, delivery: 300, ads: 120, other: 30 }
function example(a = base, b = now, cost = 500n): Row236 {
  const contribution = (p: ProfitPeriod) => BigInt(p.sales - p.fee - p.delivery - p.ads - p.other) -
    BigInt(p.qty) * cost
  return { item: { sku: '01', unit: 'шт', net: false, pair: [a, b] }, ready: true,
    before: contribution(a), after: contribution(b), cost }
}

// Total contribution rose from 700 to 750, but per unit fell from 350 to 250.
const row = example()
const offer = price(row)
check(offer?.kind === 'price' && offer.target === 1112n && offer.gain === 302n)
check(price(example(now, base)) === null)
check(price(example(base, base)) === null)
const loss = price(example(base, now, 900n))
check(loss?.target === 1167n && loss.gain === 451n)

// At price 9 the fee rounds from 7.5 to 8, leaving zero instead of at least 1/3.
const tiny = { ...base, sales: 1, qty: 3, delivery: 0, fee: 0 }
const highFee = { ...tiny, sales: 6, qty: 1, fee: 5, delivery: 1 }
const fractional = price(example(tiny, highFee, 0n))
check(fractional?.target === 10n && fractional.gain === 1n)
const large = Number.MAX_SAFE_INTEGER
check(price(example({ ...tiny, qty: 1, sales: large }, { ...tiny, qty: 1, sales: large, fee: 1 }, 0n))
  ?.target === BigInt(large) + 2n)

for (const patch of [{ refunds: -1 }, { previous: 1 }, { current: 1 }, { qty: 0 },
  { fee: -1 }, { fee: 3000 }, { sales: 0 }, { ads: 1.5 }]) {
  check(price({ ...row, item: { ...row.item, pair: [base, { ...now, ...patch }] } }) === null)
}
check(price({ ...row, ready: false }) === null)
check(price({ ...row, cost: null }) === null)
check(price({ ...row, item: { ...row.item, net: true } }) === null)
check(price({ ...row, item: { ...row.item, direct: true } }) === null)
