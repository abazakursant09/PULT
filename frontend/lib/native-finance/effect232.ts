import type { Receipt } from './audit230'
import { settle } from './settle230'

type WithDecision = Receipt & {
  decision?: { expected: number; baseline: number | null; qty: number[] }
}

type Effect = {
  name: string
  date: string
  expected: number
  actual: number | null
  difference: number | null
  saving: number | null
}

function amount(n: number): number {
  if (!Number.isSafeInteger(n) || n < 0) {
    throw new Error('Проверьте суммы заказа и прогноза в целых копейках.')
  }
  return n
}

export function effect(rows: WithDecision[]): Effect[] {
  if (!Array.isArray(rows)) throw new Error('Проверьте журнал приёмки.')
  const result: Effect[] = []
  for (const row of rows) {
    if (row.closed === null || row.decision === undefined) continue
    const { order, date, received, bad, decision } = row
    if (!decision || !Array.isArray(decision.qty) || decision.qty.length !== order.lines.length) {
      throw new Error('Строки прогноза не совпадают со строками заказа.')
    }
    const { expected, baseline, qty } = decision
    amount(expected)
    if (baseline !== null) amount(baseline)
    const cost = amount(amount(order.goods) + amount(order.packing) + amount(order.shipping))
    const recovery = row.recovery ?? { refund: 0, replaced: order.lines.map(() => 0) }
    const { open } = settle(row, recovery)
    let comparable = open === 0
    for (let i = 0; i < order.lines.length; i++) {
      if (!Number.isSafeInteger(qty[i]) || qty[i] < 0 || qty[i] > order.lines[i].qty) {
        throw new Error('Проверьте прогноз годного количества по строке заказа.')
      }
      if (received[i] - bad[i] + recovery.replaced[i] !== qty[i]) comparable = false
    }
    const actual = comparable ? amount(cost - recovery.refund) : null
    result.push({
      name: order.name, date, expected, actual,
      difference: actual === null ? null : actual - expected,
      saving: actual === null || baseline === null ? null : baseline - actual,
    })
  }
  return result
}
