import { formatDriverMoney as money } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight } from './types250'

const names = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }

function adjacent(periods: string[]) {
  if (periods.length !== 2) return false
  try {
    const span = normalize(periods, [])
    return span.beforeDays === span.afterDays &&
      Date.parse(periods[1].slice(0, 10)) - Date.parse(periods[0].slice(-10)) === 86400000
  } catch { return false }
}

export function verify62(ctx: Context): Insight[] {
  const groups = new Map<string, Set<Entry>>()
  for (const entry of ctx.entries) {
    const { shop, row } = entry
    if (!shop.id.trim() || !row.item.sku.trim()) continue
    const key = JSON.stringify([shop.id, row.item.sku])
    if (!groups.has(key)) groups.set(key, new Set())
    groups.get(key)!.add(entry)
  }
  const result: Insight[] = []
  for (const group of groups.values()) {
    const [{ shop, row, outcomes, choices }] = group
    const store = shop.id, sku = row.item.sku
    const base = { group: 'Разбор', store, sku }
    const hold = (detail: string, action: string) => {
      result.push({ ...base, title: 'План и факт не сверены', status: 'hold', amount: null, detail, action })
    }
    const shops = ctx.shops.filter(s => s.id === store)
    const items = shop.profitBasis?.filter(item => item.sku === sku)
    if (group.size !== 1 || shops.length !== 1 || shops[0] !== shop ||
        items?.length !== 1 || items[0] !== row.item || !row.ready || row.item.direct ||
        typeof row.before !== 'bigint' || typeof row.after !== 'bigint') {
      hold('Нет однозначного вклада товара.', 'Сверьте магазин, SKU, себестоимость и повторы строк.')
      continue
    }
    const [previous, current] = shop.periods
    const matches = outcomes.filter(o => o.period === current)
    const first = matches[0]
    if (!first) {
      if (choices?.includes(current))
        hold('Решение выбрано в текущем периоде.', 'Загрузите следующий полный период той же длины для этого магазина и SKU.')
      else if (choices?.includes(previous))
        hold('Исполнение прошлого решения не подтверждено.', 'Сверьте цель с выгрузкой, даты, возвраты и себестоимость SKU.')
      else
        hold('Нет результата за текущий период.', 'Сохраните выбранное действие и загрузите следующий равный период без пропусков.')
      continue
    }
    if (!adjacent(shop.periods) || (choices && !choices.includes(previous)) ||
        !Object.prototype.hasOwnProperty.call(names, first.kind) ||
        typeof first.expected !== 'bigint' || first.actual !== row.after - row.before ||
        matches.some(o => o.kind !== first.kind || o.expected !== first.expected || o.actual !== first.actual)) {
      hold('Периоды, решение или изменение вклада не совпадают.', 'Сверьте последний выбор и вклад SKU за два соседних равных периода.')
      continue
    }
    const gap = first.actual - first.expected
    result.push({ ...base, title: names[first.kind] + ': план и факт', status: 'fact', amount: first.actual,
      detail: current + ' · План изменения вклада: ' + money(first.expected, true) +
        ', факт: ' + money(first.actual, true) + ', отклонение: ' + money(gap, true) +
        '. Причина изменения не установлена.',
      action: gap < 0n || first.actual < 0n ? 'До повтора сравните объём продаж и расходы на единицу.' :
        'Проверьте, сохранится ли результат в следующем периоде.' })
  }
  return result
}
