const factors = [
  ['sales', 'Снижение продаж'],
  ['logistics', 'Рост расходов на логистику'],
  ['returns', 'Рост расходов на возвраты'],
  ['purchase', 'Рост закупочных цен'],
  ['ads', 'Рост расходов на рекламу'],
] as const

type Factor = typeof factors[number][0]

function exact(value: bigint): number {
  const amount = Number(value)
  if (!Number.isSafeInteger(amount)) throw new Error('Сумма превышает предел точного расчёта в копейках.')
  return amount
}

export function stress(
  net: number,
  inputs: Record<Factor, number>,
  rates: Record<Factor, number>,
): { rows: { label: string; loss: number }[]; loss: number; result: number } {
  if (!Number.isSafeInteger(net)) throw new Error('Укажите чистый результат в целых копейках.')
  const rows = factors.map(([key, label]) => {
    const base = inputs?.[key]
    const rate = rates?.[key]
    if (!Number.isSafeInteger(base) || base < 0) {
      throw new Error(label + ': укажите неотрицательную сумму в целых копейках.')
    }
    if (!Number.isSafeInteger(rate) || rate < 0) {
      throw new Error(label + ': укажите целое неотрицательное число базисных пунктов.')
    }
    if (key === 'sales' && rate > 10_000) throw new Error('Снижение продаж не может превышать 100%.')
    // Round each independent impact before summing; never reapply the base expenses.
    const loss = (BigInt(base) * BigInt(rate) + BigInt(5000)) / BigInt(10_000)
    return { label, loss: exact(loss) }
  })
  const loss = rows.reduce((sum, row) => sum + BigInt(row.loss), BigInt(0))
  return { rows, loss: exact(loss), result: exact(BigInt(net) - loss) }
}
