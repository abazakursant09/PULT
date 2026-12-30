import type { Live } from './types229'
import type { Line } from './types228'

function valid(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 0
}

export function claims(row: Live): { short: number; bad: number; amount: number; pending: number } {
  const lines: Line[] = row.order.lines
  const { received, bad, closed } = row
  if (!Array.isArray(lines) || !lines.length || !Array.isArray(received) || !Array.isArray(bad) ||
      received.length !== lines.length || bad.length !== lines.length) {
    throw new Error('Количество строк заказа, приёмки и брака не совпадает.')
  }
  if (closed !== null && (typeof closed !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(closed) ||
      !Number.isFinite(Date.parse(closed)) || new Date(closed).toISOString().slice(0, 10) !== closed ||
      closed < row.date)) {
    throw new Error('Проверьте дату закрытия заказа.')
  }

  const result = { short: 0, bad: 0, amount: 0, pending: 0 }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const arrived = received[i]
    const defects = bad[i]
    if (!line || !valid(line.qty) || line.qty === 0 || !valid(arrived) || arrived > line.qty ||
        !valid(defects) || defects > arrived || !valid(line.price)) {
      throw new Error('Проверьте количество заказа, приёмку, брак и цену в копейках.')
    }
    const balance = line.qty - arrived
    const short = closed === null ? 0 : balance
    result.short += short
    result.pending += balance - short
    result.bad += defects
    result.amount += (short + defects) * line.price
    if (!valid(result.short) || !valid(result.pending) || !valid(result.bad) || !valid(result.amount)) {
      throw new Error('Количество или сумма претензии превышает предел точного расчёта.')
    }
  }
  return result
}
