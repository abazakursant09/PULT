import type { Row70 } from './input70'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Insight } from './types250'

type Point = Pick<Row70, 'period' | 'sales' | 'qty' | 'net'>

function average(p: Point) {
  return p.qty !== null && Number.isSafeInteger(p.qty) && p.qty > 0 &&
    typeof p.sales === 'bigint' && p.sales >= 0n
    ? round(p.sales, BigInt(p.qty)) : null
}

function describe(p: Point) {
  const price = average(p)
  const qty = p.qty !== null && Number.isSafeInteger(p.qty) && p.qty >= 0 ? p.qty : '—'
  return `${p.period}: ${price === null ? '—' : rub(price)}, ${qty} шт., ${p.net === null ? '—' : rub(p.net)}`
}

export function price70(rows: Row70[]): Insight[] {
  return rows.map((row): Insight => {
    const { store, sku, past, qty, sales, net } = row
    const prev = past[past.length - 1]
    const base = {
      store, sku, group: 'Разбор', title: 'Средняя цена, выкупы и вклад',
      detail: [...past.slice(-2), row].map(describe).join('; ') + '.',
    }
    const hold = (action: string): Insight => ({ ...base, status: 'hold', amount: null, action })
    if (!prev) return hold('Добавьте прошлый период по этому SKU для сравнения.')
    if (prev.period >= row.period || past[past.length - 2]?.period === prev.period)
      return hold('Сверьте даты и уберите повтор периода.')
    if (qty === null || sales === null || average(row) === null || average(prev) === null)
      return hold('Сверьте продажи и выкупы за оба периода. Без выкупов средней цены нет.')
    if (net === null) return hold('Дополните данные для расчёта вклада: ' +
      (row.missing.join(', ') || 'себестоимость и расходы') + '.')

    const delta = net - prev.net
    const now = BigInt(qty), before = BigInt(prev.qty)
    // Compare exact changes per unit before rounding the displayed prices.
    const priceChange = sales * before - prev.sales * now
    const unitChange = net * before - prev.net * now
    const volumeChange = prev.net * (now - before)
    let action: string
    if (volumeChange < 0n && volumeChange < unitChange)
      action = qty < prev.qty ? 'Сначала сверьте длительность периодов и дни без остатков.'
        : 'Сначала проверьте убыток на единицу: выкупов стало больше.'
    else if (unitChange < 0n && priceChange > unitChange)
      action = 'Сначала сверьте себестоимость и удержания на единицу.'
    else if (priceChange < 0n)
      action = 'Сначала сверьте цены в заказах и условия акций. Снижение средней цены не доказывает скидку.'
    else if (qty < prev.qty)
      action = 'Сначала проверьте наличие товара и длительность периодов.'
    else
      action = 'Сверьте среднюю цену с ценами отдельных заказов и составом выкупов.'
    return { ...base, status: 'check', amount: delta, action,
      detail: base.detail + ` Вклад к прошлому периоду: ${rub(delta, true)}.` }
  })
}
