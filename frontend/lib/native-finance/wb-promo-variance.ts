export type WbVarianceKind =
  | 'volume' | 'payout' | 'returns' | 'cogs'
  | 'forward' | 'reverse' | 'withholdings' | 'compensations'

export type WbVarianceFact = {
  sold: number // Gross sold units, including returned units.
  returned: number
  sales: bigint // Gross payout before return debits.
  returns: bigint // Return debit magnitude.
  soldCost: bigint
  reversedCost: bigint
  forward: bigint
  reverse: bigint
  withholdings: bigint
  compensations: bigint
  total: bigint
  refs: Partial<Record<WbVarianceKind, string[]>>
}

export type WbVariancePlan = {
  total: bigint
  kept: number
  refunded: number
  unitPayout: bigint
  unitCost: bigint
  forward: bigint | null
  reverse: bigint | null
  withholdings: bigint | null
  compensations: bigint | null
}

type VarianceRow = { kind: WbVarianceKind; amount: bigint; refs: string[] }
type VarianceResult =
  | { status: 'uncomparable'; reason: string }
  | { status: 'complete' | 'partial'; plan: bigint; fact: bigint; delta: bigint; remainder: bigint; rows: VarianceRow[] }

const isCount = (value: number) => Number.isSafeInteger(value) && value >= 0
const zero=BigInt(0), one=BigInt(1)
const isMagnitude = (value: unknown) => typeof value === 'bigint' && value >= zero
const uncomparable = (reason: string): VarianceResult => ({ status: 'uncomparable', reason })

export function computeWbPromoVariance(plan: WbVariancePlan, fact: WbVarianceFact): VarianceResult {
  if (![plan.kept, plan.refunded, fact.sold, fact.returned].every(isCount) || fact.returned > fact.sold) {
    return uncomparable('Не сверилось число проданных и возвращённых единиц.')
  }

  const otherKinds = ['forward', 'reverse', 'withholdings', 'compensations'] as const
  if (typeof plan.total !== 'bigint' || typeof fact.total !== 'bigint' ||
    ![plan.unitPayout, plan.unitCost, fact.sales, fact.returns, fact.soldCost, fact.reversedCost,
      fact.forward, fact.reverse, fact.withholdings, fact.compensations].every(isMagnitude) ||
    !otherKinds.every(kind => plan[kind] === null || isMagnitude(plan[kind]))) {
    return uncomparable('Есть некорректная сумма в плане или факте.')
  }

  const factSubtotal = fact.sales - fact.returns - fact.soldCost + fact.reversedCost
    - fact.forward - fact.reverse - fact.withholdings + fact.compensations
  if (factSubtotal !== fact.total) return uncomparable('Статьи факта не сходятся с подтверждённым итогом.')

  const sold = BigInt(fact.sold)
  const kept = BigInt(plan.kept)
  const refunded = BigInt(plan.refunded)
  const unitMargin = plan.unitPayout - plan.unitCost
  let planSubtotal = kept * unitMargin
  let status: 'complete' | 'partial' = 'complete'
  const rows: VarianceRow[] = []
  const add = (kind: WbVarianceKind, amount: bigint) => {
    rows.push({ kind, amount, refs: [...(fact.refs[kind] ?? [])] })
  }

  add('volume', unitMargin * (sold - (kept + refunded)))
  add('payout', fact.sales - sold * plan.unitPayout)
  add('returns', refunded * plan.unitPayout - fact.returns + fact.reversedCost - refunded * plan.unitCost)
  add('cogs', sold * plan.unitCost - fact.soldCost)

  for (const kind of otherKinds) {
    const planned = plan[kind]
    if (planned === null) {
      status = 'partial'
      continue
    }
    const sign = kind === 'compensations' ? one : -one
    planSubtotal += sign * planned
    add(kind, sign * (fact[kind] - planned))
  }
  if (status === 'complete' && planSubtotal !== plan.total) {
    return uncomparable('Введённые статьи плана не сходятся с его итогом. Сверьте общую сумму расходов и компенсаций.')
  }

  const delta = fact.total - plan.total
  const remainder = delta - rows.reduce((sum, row) => sum + row.amount, zero)
  return { status, plan: plan.total, fact: fact.total, delta, remainder, rows }
}
