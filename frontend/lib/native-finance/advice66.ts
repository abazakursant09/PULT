import type { PulseShop } from './types'
import type { Product66 } from './margin66'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

export function advice66(shop: PulseShop, item: Product66, cost: bigint | null): Insight[] {
  const { sku, period, amount, qty, sales } = item
  const scope = { group: 'Разбор', store: shop.id, sku }
  const hold = (detail: string, action: string): Insight[] => [
    { ...scope, title: 'Проверка расходов SKU', detail, action, status: 'hold', amount: null },
  ]
  if (!shop.id.trim() || !sku.trim() || !period || period !== shop.periods[1])
    return hold('Не подтверждены магазин, SKU или период.', 'Сверьте товар с текущей выгрузкой магазина.')

  const source = [...new Set(item.refs.filter(s => s.trim()))].join('; ')
  const evidence = [period, item.detail, source].filter(Boolean).join(' · ')
  if (amount === null || !Number.isSafeInteger(amount))
    return hold(evidence, 'Сверьте начисления и удержания по SKU. ' + item.missing.join('; '))

  const known = BigInt(amount)
  const summary = evidence + '. До себестоимости по известным строкам: ' + rub(known) + '.'
  const missing = [...item.missing]
  if (!item.complete && !missing.length) missing.push('полный отчёт по расходам')
  if (sales === null || !Number.isSafeInteger(sales) || sales < 0) missing.push('валовые продажи')
  if (qty === null || !Number.isSafeInteger(qty) || qty <= 0) missing.push('чистое количество продаж')
  if (cost === null || cost < 0n) missing.push('себестоимость за штуку')
  if (missing.length || qty === null || cost === null)
    return hold('Частичный расчёт. ' + summary, 'До изменения цены проверьте: ' + missing.join('; ') + '.')

  const units = BigInt(qty)
  const balance = known - units * cost
  // Gross sales divided by net units need not be the actual selling price.
  const advice = balance < 0n
    ? 'До нулевого вклада не хватает ' + rub(-balance) + '. Проверьте, можно ли снизить расходы на ' +
      rub((-balance + units - 1n) / units) + ' за штуку при прежнем объёме.'
    : 'При прежнем объёме запас на дополнительные расходы — не более ' +
      rub(balance / units) + ' за штуку. Перед скидкой пересчитайте комиссии.'
  return [{ ...scope, status: 'fact', amount: balance, title: 'Цена и расходы · ' + sku,
    detail: summary + ' Вклад: ' + rub(known) + ' − ' + qty + ' × ' + rub(cost) + ' = ' +
      rub(balance) + '. Это не чистая прибыль.',
    action: advice + ' В следующем равном периоде сравните вклад SKU и число выкупов. Изменение не доказывает причину.' }]
}
