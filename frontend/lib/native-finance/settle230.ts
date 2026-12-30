import { claims } from './claims229'
import type { Order } from './types228'
import type { Live } from './types229'
import type { Recovery } from './types230'

export function settle(row: Live, rec: Recovery): { claim: number; credit: number; open: number } {
  if (!row?.order) throw new Error('Не указан заказ для расчёта претензии.')
  const order: Order = row.order
  const claim = claims(row).amount
  if (!rec || !Number.isSafeInteger(rec.refund) || rec.refund < 0) {
    throw new Error('Укажите сумму возврата целым числом копеек не меньше нуля.')
  }
  if (!Array.isArray(rec.replaced) || rec.replaced.length !== order.lines.length) {
    throw new Error('Количество строк замены не совпадает с заказом.')
  }

  let credit = rec.refund
  if (credit > claim) throw new Error('Возврат превышает сумму претензии.')
  for (let i = 0; i < order.lines.length; i++) {
    const line = order.lines[i]
    const qty = rec.replaced[i]
    const short = row.closed === null ? 0 : line.qty - row.received[i]
    if (!Number.isSafeInteger(qty) || qty < 0 || qty > short + row.bad[i]) {
      throw new Error(`Строка ${i + 1}: проверьте количество замен по недостаче и браку.`)
    }
    const value = qty * line.price
    if (value > claim - credit) {
      throw new Error('Возврат и стоимость замен вместе превышают сумму претензии.')
    }
    credit += value
  }
  return { claim, credit, open: claim - credit }
}
