import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Entry, Insight } from './types250'

function percent(contribution: bigint, revenue: bigint): string {
  const magnitude = contribution < 0n ? -contribution : contribution
  const rate = round(magnitude * 10000n, revenue)
  const sign = contribution < 0n && rate !== 0n ? '−' : ''
  return sign + String(rate / 100n) + ',' + String(rate % 100n).padStart(2, '0') + '%'
}

function unitEconomics({ shop, row, points }: Entry, duplicate: boolean): Insight[] {
  const { item, cost, after } = row
  const { sku, unit } = item
  const scope = { group: 'Разбор', store: shop.id, sku }
  const hold = (detail: string, action: string): Insight[] => [
    { ...scope, status: 'hold', amount: null, title: 'Экономика единицы не подтверждена', detail, action },
  ]
  const period = shop.periods[1]
  if (duplicate || !shop.id.trim() || !sku.trim() || !unit.trim() || !period?.trim() ||
      item.pair.length !== 2 || shop.partial?.rows.some(r => r.sku === sku) ||
      (shop.profitBasis && !shop.profitBasis.includes(item))) {
    return hold('Нужна одна полная строка товара за текущий период.',
      'Сверьте магазин, SKU, единицу измерения, период и повторы.')
  }
  if (item.net !== false || item.direct) {
    return hold('Нет подтверждённой выручки до удержаний.',
      'Разделите валовые продажи и комиссию. Нетто-сумму нельзя принимать за цену продажи.')
  }
  if (row.ready !== true || typeof cost !== 'bigint' || cost < 0n || typeof after !== 'bigint') {
    return hold('Вклад или себестоимость единицы не подтверждены.', 'Сверьте закупочную стоимость и расходы по SKU.')
  }
  const p = item.pair[1]
  if (!Number.isSafeInteger(p.other)||![p.sales, p.qty, p.fee, p.delivery, p.ads].every(n => Number.isSafeInteger(n) && n >= 0) ||
      !p.qty || !p.sales) {
    return hold('Нет положительного объёма продаж или в расходах есть корректировки.',
      'Сверьте количество, выручку и суммы удержаний в копейках.')
  }
  if (p.previous !== 0 || !Number.isSafeInteger(p.current) || p.current < 0 || p.current >= p.qty ||
      !Number.isSafeInteger(p.refunds) || p.refunds > 0 || (p.refunds < 0) !== (p.current > 0) ||
      p.sales + p.refunds <= 0) {
    return hold('Возвраты не позволяют подтвердить число оставшихся продаж и выручку.',
      'Свяжите суммы возвратов с количеством и исходными продажами. Отделите возвраты прошлых периодов.')
  }

  const qty = BigInt(p.qty - p.current)
  const revenue = BigInt(p.sales) + BigInt(p.refunds)
  const costs: [string, bigint, string][] = [
    ['Себестоимость', cost * qty, 'Сверьте закупочную цену и состав единицы с накладной.'],
    ['Комиссия', BigInt(p.fee), 'Сверьте ставку категории и базу начисления с отчётом площадки.'],
    ['Доставка', BigInt(p.delivery), 'Сверьте габариты, маршрут и тариф по отправлениям.'],
    ['Реклама', BigInt(p.ads), 'Сверьте расходы кампаний с выкупами и контрольной группой.'],
    [p.other<0?'Корректировка расходов':'Прочие расходы', BigInt(p.other), 'Разберите удержания по операциям и актам.'],
  ]
  const total = costs.reduce((sum, [, value]) => sum + value, 0n)
  const current = points.filter(point => point.period === period)
  if (revenue - total !== after || current.length > 1 || (p.other<0&&current.length!==1) || current.some(point =>
    point.contribution !== after || point.cost !== cost || point.qty !== p.qty ||
    point.sales !== p.sales || point.refunds !== p.refunds || point.fee !== p.fee ||
    point.delivery !== p.delivery || point.ads !== p.ads || point.other !== p.other)) {
    return hold('Данные периода и расчёт вклада не сходятся.',
      'Сверьте продажи за вычетом возвратов, себестоимость и все удержания до копейки.')
  }

  const perUnit = round(after, qty)
  const price = round(revenue, qty)
  const largest = costs.reduce((a, b) => b[1] > a[1] ? b : a)
  const leaders = costs.filter(([, value]) => value === largest[1])
  const fact = { ...scope, status: 'fact' as const }
  return [
    { ...fact, title: 'Вклад на проданную единицу', amount: perUnit,
      detail: `${period}: ${rub(after)} на ${qty} ед. после возвратов — ${rub(perUnit)} за единицу (${unit}).`+
        (p.other<0?' Учтена корректировка расходов '+rub(BigInt(p.other))+' за период.':''),
      action: 'Сравните с целевым вкладом на единицу. Это не чистая прибыль.' },
    { ...fact, title: 'Доля вклада в выручке', amount: null,
      detail: `${percent(after, revenue)}: вклад ${rub(after)} из ${rub(revenue)} после возвратов, до удержаний.`,
      action: 'Сравнивайте с товарами на той же базе выручки, не с наценкой на себестоимость.' },
    { ...fact, title: 'Средняя цена проданной единицы', amount: price,
      detail: `${rub(revenue)} / ${qty} ${unit} = ${rub(price)}. Продано: ${p.qty}, возвращено из них: ${p.current}.`,
      action: 'Сверьте с ценами сделок после скидок, а не с ценой витрины.' },
    { ...fact, title: 'Расходы на единицу', amount: round(total, qty),
      detail: costs.map(([name, value]) => name + ': ' + rub(round(value, qty))).join('; ') + '.',
      action: 'Сверяйте по итогам периода: округлённые компоненты могут не сложиться до копейки.' },
    { ...scope, title: 'Что проверить первым', status: 'check', amount: null,
      detail: total === 0n ? 'Все указанные затраты равны нулю.' :
        `${leaders.map(([name]) => name).join(', ')} — ${rub(round(largest[1], qty))} на единицу. Размер статьи не доказывает переплату.`,
      action: total === 0n ? 'Подтвердите нулевые затраты по первичным документам.' :
        leaders.map(([, , action]) => action).join(' ') },
  ]
}

export function margin341(ctx: Context): Insight[] {
  const entries = new Map<string, Entry>()
  const duplicates = new Set<string>()
  for (const entry of ctx.entries) {
    const id = JSON.stringify([entry.shop.market, entry.shop.id, entry.row.item.sku])
    if (entries.has(id)) duplicates.add(id)
    else entries.set(id, entry)
  }
  return [...entries].flatMap(([id, entry]) => unitEconomics(entry, duplicates.has(id)))
}
