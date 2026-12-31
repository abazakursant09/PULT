import type { Item68 } from './input68'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Insight } from './types250'

export function speed68(rows: Item68[]): Insight[] {
  return rows.map(({ store, sku, period, days, cost, qty, net, missing }): Insight => {
    const base = { store, sku, group: 'Разбор' }
    const hold = (action: string): Insight => ({ ...base, status: 'hold', amount: null,
      title: 'Скорость возврата капитала не рассчитана',
      detail: 'Нужны сумма закупки проданных единиц, вклад и срок до выплаты.', action })
    if (days === null || !Number.isSafeInteger(days) || days <= 0)
      return hold('Укажите срок от закупки до выплаты в целых днях больше нуля.')
    if (qty === null || !Number.isSafeInteger(qty) || qty <= 0 || typeof cost !== 'bigint' || cost <= 0n)
      return hold('Проверьте число проданных единиц и закупочную цену за штуку. Оба значения должны быть положительными.')
    if (typeof net !== 'bigint' || missing.length)
      return hold('Сверьте вклад после себестоимости: ' + (missing.join('; ') || 'не хватает данных о доходах и расходах.'))

    const capital = cost * BigInt(qty)
    const duration = BigInt(days)
    const cycles = round(3000n, duration)
    const speed = cycles === 0n ? 'менее 0,01' : cycles / 100n + ',' + String(cycles % 100n).padStart(2, '0')
    // One ruble is 100 kopecks. Round only the final ratio, not the cycle count.
    const amount = round(net * 30n * 100n, capital * duration)
    const rate = amount === 0n && net !== 0n
      ? (net < 0n ? 'минус' : 'плюс') + ' менее 1 коп.' : rub(amount)
    return { ...base, status: 'model', amount, title: 'Вклад на 1 ₽ закупки за 30 дней: ' + rate,
      detail: `${period}. Закупка ${rub(capital)}, вклад ${rub(net)}. По вашему сроку до выплаты (${days} дн.) за 30 дней — ${speed} оборота. Без реинвестирования.`,
      action: net < 0n ? 'Вклад отрицательный. Проверьте цену и расходы до новой закупки.'
        : 'Сравните товары при той же экономике продаж. Срок выплаты не гарантирует повторных продаж.' }
  })
}
