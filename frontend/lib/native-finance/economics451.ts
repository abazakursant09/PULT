import { formatDriverMoney as rub } from './money'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry, Insight } from './types250'

const fields = ['sales', 'refunds', 'fee', 'delivery', 'ads', 'other', 'qty'] as const

function bridge(shop: PulseShop, sku: string, entry?: Entry, blocked = false): Insight {
  const scope = { group: 'Разбор', store: shop.id, sku }
  const hold = (detail: string, action: string): Insight => ({
    ...scope, title: 'Экономика SKU неполна', status: 'hold', amount: null, detail, action,
  })
  if (blocked || !entry || !sku.trim()) {
    return hold('Нет однозначной строки товара.', 'Сверьте пропуски и повторы SKU в отчёте магазина.')
  }
  const { row, points } = entry
  const { item, cost, after } = row
  const [previous, period] = shop.periods
  const p = item.pair?.[1]
  if (!period || !p || !row.ready || item.direct || typeof item.net !== 'boolean' ||
      typeof after !== 'bigint' || typeof cost !== 'bigint' || cost < 0n) {
    return hold('Не подтверждены начисления, вклад или себестоимость.',
      'Сверьте детализацию текущего периода и стоимость единицы товара.')
  }
  if (![...fields.map(k => p[k]), p.current, p.previous].every(Number.isSafeInteger) ||
      p.sales < 0 || p.refunds > 0 || p.current < 0 || p.current > p.qty || p.previous < 0) {
    return hold('Не сходятся количество, знаки или суммы в копейках.',
      'Сверьте продажи и разделите возвраты текущих и прошлых продаж.')
  }
  if (item.net && p.fee !== 0) {
    return hold('Начисление уже за вычетом комиссии, но комиссия указана отдельно.',
      'Уточните базу начислений. Не вычитайте комиссию повторно.')
  }
  const current = points.filter(point => point.period === period)
  if (points.length && (current.length !== 1 || fields.some(k => current[0][k] !== p[k]) ||
      current[0].cost !== cost || current[0].contribution !== after)) {
    return hold('История и расчёт текущего периода не совпадают.',
      'Сверьте период, суммы строк, количество, себестоимость и вклад.')
  }
  let restored = 0n
  if (p.previous) {
    const prior = points.filter(point => point.period === previous)
    const old = item.pair[0]
    if (!previous || prior.length !== 1 || !old || typeof prior[0].cost !== 'bigint' || prior[0].cost < 0n ||
        !Number.isSafeInteger(old.current) || old.current < 0 || !Number.isSafeInteger(old.qty) ||
        old.qty !== prior[0].qty || p.previous > old.qty - old.current ||
        Date.parse(period.slice(0, 10)) - Date.parse(previous.slice(-10)) !== 86400000) {
      return hold('Не подтверждена себестоимость возвратов прошлых продаж.',
        'Свяжите возвраты с соседним периодом и проверьте стоимость и число выкупленных единиц.')
    }
    restored = BigInt(p.previous) * prior[0].cost
  }

  const revenue = BigInt(p.sales) + BigInt(p.refunds)
  const platform = revenue - BigInt(p.fee) - BigInt(p.delivery) - BigInt(p.ads) - BigInt(p.other)
  const units = p.qty - p.current
  const goods = cost * BigInt(units)
  const calculated = platform - goods + restored
  const gap = calculated - after
  const detail = [
    `${period}. Начисления ${rub(BigInt(p.sales))}, возвраты ${rub(BigInt(p.refunds))}, остаток ${rub(revenue)}.`,
    item.net ? 'Комиссия уже учтена.' : `Комиссия ${rub(BigInt(p.fee))}.`,
    `Доставка ${rub(BigInt(p.delivery))}, реклама ${rub(BigInt(p.ads))}, прочие ${rub(BigInt(p.other))}. После расходов ${rub(platform)}.`,
    `Себестоимость: ${units} × ${rub(cost)} = ${rub(goods)}.`,
    p.previous ? `Восстановлено по прошлым возвратам: ${rub(restored)}.` : '',
    `Вклад ${rub(calculated)}.`,
  ].filter(Boolean).join(' ')
  if (gap !== 0n) return {
    ...scope, title: 'Расхождение вклада по SKU', status: 'check', amount: null,
    detail: `${detail} В отчёте ${rub(after)}. Расчёт минус отчёт: ${rub(gap, true)}.`,
    action: 'Проверьте знаки корректировок и повторные удержания до использования суммы.',
  }
  return { ...scope, title: 'От начислений до вклада SKU', status: 'fact', amount: calculated, detail,
    action: 'Используйте только итоговый вклад. Это не чистая прибыль магазина.' }
}

export function economics451(ctx: Context): Insight[] {
  const groups = new Map<string, { shop: PulseShop; sku: string; item?: ProfitSku; entry?: Entry; blocked: boolean }>()
  function group(shop: PulseShop, sku: string) {
    const key = JSON.stringify([shop.market, shop.id, sku])
    if (!groups.has(key)) groups.set(key, { shop, sku, blocked: false })
    return groups.get(key)!
  }
  for (const shop of ctx.shops) {
    for (const item of shop.profitBasis ?? []) {
      const g = group(shop, item.sku)
      if (g.item) g.blocked = true
      g.item = item
    }
    for (const partial of shop.partial?.rows ?? []) group(shop, partial.sku).blocked = true
  }
  const allowed = new Set(ctx.shops)
  for (const e of ctx.entries) {
    if (!allowed.has(e.shop)) continue
    const g = group(e.shop, e.row.item.sku)
    if (g.entry || (g.shop.profitBasis && g.item !== e.row.item)) g.blocked = true
    g.entry = e
  }
  const ids=new Map<string,number>()
  for(const s of ctx.shops)ids.set(s.id,(ids.get(s.id)??0)+1)
  return Array.from(groups.values(), g => bridge(g.shop, g.sku, g.entry, g.blocked || !g.shop.id.trim() || ids.get(g.shop.id)!==1))
}
