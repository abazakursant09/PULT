import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { PulseShop } from './types'
import type { Insight } from './types250'

export type Product66 = {
  sku: string; period: string; amount: number | null; qty: number | null; sales: number | null
  complete: boolean; detail: string; missing: string[]; refs: string[]
}

function percent(value: bigint, sales: bigint): string {
  const rate = round((value < 0n ? -value : value) * 10000n, sales)
  return (value < 0n && rate ? '−' : '') + String(rate / 100n) + ',' +
    String(rate % 100n).padStart(2, '0') + '%'
}

export function margin66(shop: PulseShop, item: Product66, cost: bigint | null): Insight[] {
  const { sku, period, amount, qty, sales } = item
  const scope = { group: 'Разбор', store: shop.id, sku }
  const evidence = [period, item.detail, ...item.refs].filter(Boolean).join(' · ')
  const hold = (detail: string, action: string): Insight => ({
    ...scope, status: 'hold', title: 'Рентабельность не подтверждена', amount: null,
    detail: [detail, evidence].filter(Boolean).join(' '), action,
  })
  if (!sku.trim() || !period.trim() || !shop.id.trim() || amount === null || !Number.isSafeInteger(amount)) {
    return [hold('Нет сверенной суммы по товару.', 'Сверьте магазин, SKU, период и сумму после расходов.')]
  }
  const balance = BigInt(amount)
  const missing = [...item.missing]
  if (item.complete !== true && !missing.length) missing.push('полнота расходов')
  if ((sales === null || !Number.isSafeInteger(sales) || sales <= 0)&&!missing.some(s=>/валовые продажи/i.test(s))) missing.push('валовые продажи')
  const units = qty !== null && Number.isSafeInteger(qty) && qty > 0 ? BigInt(qty) : null
  if (!units) missing.push('чистое количество после возвратов')
  const goods = units && typeof cost === 'bigint' && cost >= 0n ? cost * units : null
  if (typeof cost !== 'bigint' || cost < 0n) missing.push('себестоимость за штуку')
  if (missing.length || goods === null || units === null || sales === null) {
    const partial = goods === null ? balance : balance - goods
    return [{ ...scope, status: 'check', title: goods===null?'Остаток до себестоимости':'Вклад по известным расходам', amount: partial,
      detail: evidence+'\n'+(goods===null?(cost!==null&&!units?'Цена сохранена, но без количества не применена. ':''):
        `${rub(balance)} − ${rub(goods)} = ${rub(partial)}. `)+'Расчёт частичный. Это не чистая прибыль.',
      action: 'Для расчёта порогов проверьте: ' + [...new Set(missing)].join(', ') + '.' }]
  }

  const gross = BigInt(sales)
  const contribution = balance - goods
  const expenses = gross - balance
  const result: Insight = { ...scope, status: 'fact', title: 'Вклад после себестоимости',
    amount: contribution,
    detail: `${evidence}\n${rub(balance)} − ${rub(goods)} за ${units} шт. = ${rub(contribution)}. Это ${percent(contribution, gross)} от продаж.`,
    action: 'Сравните с целевой долей вклада. Постоянные расходы и налог здесь не учтены.' }
  if (expenses < 0n) {
    return [result, hold('Сумма после расходов выше валовых продаж.',
      'Отделите компенсации и корректировки перед расчётом цены и лимита.')]
  }
  const floor = (expenses + goods + units - 1n) / units
  const extra = contribution > 0n ? contribution : 0n
  return [result, {
    ...scope, status: 'model', title: 'Порог цены за штуку', amount: floor,
    detail: `${period}: от ${rub(floor)} за штуку при ${units} шт., себестоимости партии ${rub(goods)} и неизменных прочих расходах ${rub(expenses)}.`,
    action: 'До изменения цены пересчитайте процентные комиссии и проверьте спрос.',
  }, {
    ...scope, status: 'model', title: 'Допустимый дополнительный расход по SKU', amount: extra,
    detail: `${period}: до ${rub(extra)} на весь объём при тех же продажах и расходах. ` +
      (contribution < 0n ? `До нулевого вклада не хватает ${rub(-contribution)}.` : 'Это предел до нулевого вклада, не свободные деньги.'),
    action: 'Не складывайте этот лимит с вкладом. Перед расходом проверьте резерв и платежи.',
  }]
}
