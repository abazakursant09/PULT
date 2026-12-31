import { funds } from './funds229'
import type { Live } from './types229'
import type { Event234 } from './types234'

type Scheduled = Live & { schedule234?: { date: string; amount: number }[] }

function checkDate(date: string): void {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error('Укажите существующую дату в формате ГГГГ-ММ-ДД.')
  }
}

export function obligations(rows: Scheduled[], today: string): Event234[] {
  checkDate(today)
  funds(rows, 0)
  const events: Event234[] = []
  for (const [index, row] of rows.entries()) {
    const { order, schedule234 } = row
    const gross = order.goods + order.packing + order.shipping
    if (schedule234 !== undefined && !Array.isArray(schedule234)) {
      throw new Error('Проверьте график платежей поставщику.')
    }
    const scheduled = Boolean(schedule234?.length)
    const parts = scheduled ? [...schedule234!] : [{ date: today, amount: gross }]
    let remaining = gross
    for (const part of parts) {
      if (!part || !Number.isSafeInteger(part.amount) || part.amount < 0 ||
          (scheduled && part.amount === 0) || part.amount > remaining) {
        throw new Error('Проверьте сумму платежа в копейках и полную стоимость заказа.')
      }
      checkDate(part.date)
      remaining -= part.amount
    }
    if (remaining !== 0) {
      throw new Error('Сумма графика должна покрывать весь заказ с упаковкой и доставкой до вычета оплаты.')
    }

    let paid = row.paid
    parts.sort((a, b) => a.date.localeCompare(b.date))
    for (const [i, part] of parts.entries()) {
      const applied = Math.min(paid, part.amount)
      paid -= applied
      const amount = part.amount - applied
      if (!amount) continue
      const overdue = part.date < today
      const note = overdue ? 'просрочено с ' + part.date : scheduled ? 'по графику' : 'без графика'
      events.push({
        id: 'order234:' + index + ':' + i, kind: 'bill', amount,
        date: overdue ? today : part.date,
        label: order.name + ' · заказ №' + (index + 1) + ' · ' + note,
      })
    }
  }
  return events.sort((a, b) => a.date.localeCompare(b.date))
}
