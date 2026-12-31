import { formatDriverMoney as rub, roundDriverDivision } from './money'
import type { Context, Insight, Point } from './types250'
import type { PulseShop } from './types'

type ReturnCase = {
  sku: string | null; order: string | null; ref: string
  fees?: { reverse?: number | null } | null
}
type Register = { items: ReturnCase[]; omitted?: number }

function reverse(shop: PulseShop, sku: string): Insight {
  const register = (shop as PulseShop & { returns219?: Register }).returns219
  const rows = register?.items?.filter(r => r.sku === sku) ?? []
  const orders = new Set<string>(), refs = new Set<string>()
  let total = 0n
  for (const row of rows) {
    const cost = row.fees?.reverse, order = row.order?.trim(), ref = row.ref?.trim()
    if (!order || !ref || orders.has(order) || refs.has(ref) ||
        cost == null || !Number.isSafeInteger(cost) || cost < 0) break
    orders.add(order)
    refs.add(ref)
    total += BigInt(cost)
  }
  if (!rows.length || register?.omitted || refs.size !== rows.length) {
    return { title: 'Обратная доставка', status: 'hold', amount: null,
      detail: 'Возврат денег за товар и общая логистика не показывают цену обратной перевозки.',
      action: 'Сверьте отдельные начисления за обратный путь по SKU, заказу и строке отчёта.' }
  }
  return { title: 'Обратная доставка', status: 'fact', amount: total,
    detail: 'По реестру возвратов: ' + rub(total) + ' · ' + [...refs].join('; ') +
      '. Без стоимости товара. Не прибавляйте к общей доставке повторно.',
    action: 'Сверьте обратные рейсы с актами перевозчика и корректировками.' }
}

function usable(p: Point | undefined): p is Point {
  return !!p && Number.isSafeInteger(p.qty) && p.qty > 0 &&
    Number.isSafeInteger(p.delivery) && p.delivery >= 0
}

export function delivery282(ctx: Context): Insight[] {
  const result: Insight[] = []
  let first: Insight | undefined
  for (const { shop, row, points } of ctx.entries) {
    const { sku, unit } = row.item
    const scope = { group: 'Разбор', store: shop.id, sku }
    const add = (line: Insight) => result.push({ ...line, ...scope })
    const a = points[points.length - 2], b = points[points.length - 1]
    add(reverse(shop, sku))
    if (!usable(b)) {
      add({ title: 'Доставка на единицу', status: 'hold', amount: null,
        detail: 'Нет подтверждённого расхода или положительного объёма продаж.',
        action: 'Уточните число проданных единиц и начисления за доставку по SKU.' })
      continue
    }
    const qty = BigInt(b.qty), cost = BigInt(b.delivery)
    const average = roundDriverDivision(cost, qty)
    add({ title: 'Доставка на единицу', status: 'fact', amount: average,
      detail: b.period + ': ' + rub(cost) + ' на ' + qty + ' ' + unit + ' = ' + rub(average) +
        ' за единицу в среднем. Это не тариф за рейс.',
      action: 'Сопоставьте средний расход с маршрутами и габаритами отправлений.' })

    if (usable(a) && a.period !== b.period) {
      const prior = BigInt(a.delivery)
      // Round the scaled total once. The residual reconciles exactly to the actual change.
      const scaled = roundDriverDivision(prior * qty, BigInt(a.qty))
      const volume = scaled - prior, rate = cost - scaled
      add({ title: 'Изменение доставки: объём и ставка', status: 'fact', amount: cost - prior,
        detail: a.period + ' → ' + b.period + '. Объём: ' + rub(volume, true) +
          '; средняя ставка: ' + rub(rate, true) + '; всего: ' + rub(cost - prior, true) + '.',
        action: 'Проверьте состав маршрутов: изменение среднего расхода не доказывает смену тарифа.' })
      if (rate > 0n && (!first || rate > first.amount!)) {
        first = { ...scope, title: 'Сначала проверьте доставку по SKU ' + sku,
          status: 'check', amount: rate,
          detail: shop.label + ' · ' + b.period + ': на ' + rub(rate) +
            ' больше, чем при прежней средней ставке. Это не подтверждённая переплата.',
          action: 'Сверьте дорогие отправления, объёмный вес и тарифную зону с детализацией.' }
      }
    } else {
      add({ title: 'Изменение доставки: объём и ставка', status: 'hold', amount: null,
        detail: 'Не определена средняя ставка прошлого периода.',
        action: 'Добавьте сопоставимый период с продажами и расходами на доставку.' })
    }

    const ceiling = cost + b.contribution
    if (!row.ready || b.cost === null || ceiling < 0n) {
      add({ title: 'Порог тарифа', status: 'hold', amount: null,
        detail: !row.ready || b.cost === null ? 'Нет подтверждённой себестоимости.' :
          'Даже при бесплатной доставке вклад останется отрицательным: ' + rub(ceiling) + '.',
        action: !row.ready || b.cost === null ? 'Подтвердите себестоимость для этого SKU.' :
          'Проверьте цену и прочие затраты до переговоров о тарифе.' })
    } else {
      const limit = ceiling / qty
      add({ title: 'Порог тарифа на единицу', status: 'model', amount: limit,
        detail: 'При прежних продажах и прочих затратах максимум ' + rub(limit) +
          ' за единицу для неотрицательного вклада. На весь объём — ' + rub(ceiling) + '.',
        action: 'Сравните с полной стоимостью доставки на единицу, включая доплаты.' })
    }
  }
  if (first) result.unshift(first)
  return result
}
