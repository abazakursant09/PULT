import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { guard60 } from './guard60'
import type { Context, Entry, Insight } from './types250'

function scenario({ shop, row }: Entry, matched: boolean): Insight {
  const { item, cost, after } = row
  const scope = { group: 'Цены', store: shop.id, sku: item.sku }
  const hold = (action: string): Insight => ({
    ...scope, status: 'hold', amount: null, title: 'Минимальная цена не рассчитана',
    detail: 'Нельзя проверить сохранение вклада при снижении выкупов.', action,
  })
  if (item.net !== false || item.direct) return hold('Загрузите валовые продажи и отдельную комиссию по SKU.')
  if (!matched || !item.sku.trim() || !item.unit.trim() || !shop.periods[1] || item.pair?.length !== 2) {
    return hold('Сверьте SKU и единицу измерения с полной детализацией текущего периода.')
  }
  if (!row.ready || typeof cost !== 'bigint' || cost < 0n || typeof after !== 'bigint') {
    return hold('Подтвердите себестоимость единицы и вклад товара.')
  }
  const p = item.pair[1]
  if (p.refunds !== 0 || p.previous !== 0 || p.current !== 0) {
    return hold('Отделите возвраты и подтвердите число выкупов без возвратов.')
  }
  if (!Number.isSafeInteger(p.qty) || p.qty < 2) return hold('Для потери одного выкупа нужны хотя бы два выкупа.')
  if (![p.sales, p.fee, p.delivery, p.ads, p.other].every(v => Number.isSafeInteger(v) && v >= 0) ||
      p.sales <= p.fee) return hold('Сверьте выручку до комиссии, комиссию и все статьи расходов.')

  const qty = BigInt(p.qty), sales = BigInt(p.sales), fee = BigInt(p.fee)
  const delivery = BigInt(p.delivery), fixed = BigInt(p.ads) + BigInt(p.other)
  if (sales - fee - delivery - fixed - cost * qty !== after) {
    return hold('Сверьте фактический вклад с расходами и себестоимостью за ' + shop.periods[1] + '.')
  }
  const left = qty - 1n
  const expenses = cost * left + round(delivery * left, qty) + fixed
  // Commission is rounded half up on the entire sale. Net receipts must
  // strictly exceed required - 0.5 before rounding, including at exact ties.
  function minimum(goal: bigint) {
    const required = expenses + goal
    if (required <= 0n) return 1n
    return ((2n * required - 1n) * sales) / (2n * left * (sales - fee)) + 1n
  }
  const price = minimum(after)
  const revenue = price * left
  const margin = revenue - round(revenue * fee, sales) - expenses - after
  return {
    ...scope, status: 'model', amount: price, title: 'Минимальная цена при потере одного выкупа',
    detail: shop.periods[1] + ': ' + qty + ' → ' + left + ' выкупов. Средняя цена сейчас ' +
      rub(round(sales, qty)) + ', минимум до комиссии — ' + rub(price) + ' за единицу. ' +
      'Фактический вклад ' + rub(after) + ', запас к нему ' + rub(margin) + '.' +
      (after < 0n ? ' Это сохранение убытка. Для выхода в ноль нужно от ' + rub(minimum(0n)) + '.' : ''),
    action: 'Сверьте долю комиссии и доставку на единицу. Реклама и прочие расходы фиксированы. ' +
      'Если выкупов меньше ' + left + ', пересчитайте цену: это сценарий, не прогноз спроса.',
  }
}

export function price471(ctx: Context): Insight[] {
  const valid = guard60(ctx)
  return ctx.entries.map(entry => scenario(entry, valid(entry, 'price')))
}
