import { formatDriverMoney as rub } from './money'
import type { Item78, Pick78 } from './plan78'
import type { Insight } from './types250'

function date(value: string) {
  const time = Date.parse(value)
  return /^\d{4}-\d\d-\d\d$/.test(value) && Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === value
}

function source(values: string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

export function calendar78(items: Item78[], budget: number, picks: Pick78[], store: string): Insight[] {
  const scope = { store, group: 'Разбор' }
  const hold = (detail: string, pick?: Pick78): Insight[] => [{
    ...scope, sku: pick?.sku, status: 'hold', amount: null, title: 'Календарь не подтверждён',
    detail: detail + source(pick?.refs ?? []),
    action: 'Сверьте распределение бюджета, цены, объёмы и сроки поставщиков.',
  }]
  if (!store.trim() || !Number.isSafeInteger(budget) || budget < 0)
    return hold('Проверьте магазин и бюджет.')
  let balance = BigInt(budget)
  if (!picks.length) return [{
    ...scope, status: 'hold', amount: null, title: 'Без заказа',
    detail: 'Закупки не запланированы. Остаток бюджета: ' + rub(balance) + '.' + source(items.flatMap(i => i.refs)),
    action: 'Проверьте потребность, доступный бюджет и порог прибыли.',
  }]

  const used = new Map<string, bigint>()
  const seen = new Set<string>()
  const result: Insight[] = []
  for (const p of [...picks].sort((a, b) => a.order.localeCompare(b.order))) {
    const matches = items.filter(i => i.sku === p.sku)
    const item = matches[0]
    const offers = item?.offers.filter(o => o.supplier === p.supplier)
    if (matches.length !== 1 || offers?.length !== 1)
      return hold('Нет однозначного предложения для строки закупки.', p)
    const offer = offers[0]
    const key = JSON.stringify([p.sku, p.supplier])
    const slot = JSON.stringify([key, p.order])
    if (seen.has(slot)) return hold('Повтор позиции у поставщика на одну дату.', p)
    seen.add(slot)
    const lead = [offer.production, offer.transit, offer.acceptance, offer.delay]
    if (!date(p.order) || !date(p.arrival) || !date(item.asOf) || p.order < item.asOf ||
        !lead.every(n => Number.isSafeInteger(n) && n >= 0) ||
        Date.parse(p.arrival) - Date.parse(p.order) !== lead.reduce((a, b) => a + b, 0) * 86400000)
      return hold('Дата заказа или поступления не согласуется со сроками поставки.', p)
    if (![p.qty, p.cost, p.profit, offer.cost, offer.capacity, item.net, item.target]
      .every(n => Number.isSafeInteger(n) && n >= 0) || !p.qty)
      return hold('Проверьте количество и суммы закупки.', p)
    const qty = BigInt(p.qty)
    const total = qty * BigInt(offer.cost)
    const profit = qty * BigInt(item.net) - total
    const allocated = (used.get(key) ?? 0n) + qty
    if (allocated > BigInt(offer.capacity) || total !== BigInt(p.cost) ||
        profit !== BigInt(p.profit) || profit < qty * BigInt(item.target))
      return hold('Не сходятся объём, расходы или прибыль по позиции.', p)
    used.set(key, allocated)
    if (total > balance) return hold('Расходы превышают общий бюджет закупок.', p)
    balance -= total
    result.push({ ...scope, sku: p.sku, status: 'model', amount: total,
      title: p.order + ' · ' + p.supplier + ' · ' + p.sku,
      detail: 'Заказ: ' + qty + ' шт. × ' + rub(BigInt(offer.cost)) + ' = ' + rub(total) +
        '. Поступление: ' + p.arrival + '. Прибыль при продаже: ' + rub(profit) +
        '. Остаток бюджета: ' + rub(balance) + '.' + source([...p.refs, ...item.refs, ...offer.refs]),
      action: 'Подтвердите цену и дату поставки. Это план, заказ не оформлен.' })
  }
  return result
}
