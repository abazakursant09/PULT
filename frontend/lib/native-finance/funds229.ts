import { validate } from './ledger228'
import type { Live } from './types229'

function checkDate(day: string | null, start: string): void {
  if (day === null) return
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
      !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day ||
      day < start) {
    throw new Error('Укажите существующую дату не раньше даты заказа в формате ГГГГ-ММ-ДД.')
  }
}

export function funds(rows: Live[], budget: number): {
  committed: number; paid: number; due: number; free: number; over: number
} {
  if (!Number.isSafeInteger(budget) || budget < 0) {
    throw new Error('Укажите неотрицательный бюджет в целых копейках.')
  }
  validate(rows)
  let committed = 0
  let paid = 0
  for (const row of rows) {
    checkDate(row.due, row.date)
    checkDate(row.closed, row.date)
    if (!Array.isArray(row.bad) || row.bad.length !== row.received.length) {
      throw new Error('Число строк брака не совпадает с приёмкой.')
    }
    for (const [i, bad] of row.bad.entries()) {
      if (!Number.isSafeInteger(bad) || bad < 0 || bad > row.received[i]) {
        throw new Error('Количество брака должно быть целым от нуля до принятого количества.')
      }
    }
    const { goods, packing, shipping } = row.order
    const full = goods + packing + shipping
    if (!Number.isSafeInteger(row.paid) || row.paid < 0 || row.paid > full) {
      throw new Error('Проверьте сумму оплаты с учётом аванса: она не может превышать стоимость заказа.')
    }
    committed += full
    if (!Number.isSafeInteger(committed)) {
      throw new Error('Общая стоимость заказов превышает предел точного расчёта в копейках.')
    }
    paid += row.paid
  }
  return { committed, paid, due: committed - paid,
    free: Math.max(0, budget - committed), over: Math.max(0, committed - budget) }
}
