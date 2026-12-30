import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

function threshold(label: string, limit: bigint, spent: bigint): string {
  if (limit < 0n) return label + ': даже без рекламы не хватает ' + rub(-limit)
  const gap = limit - spent
  return label + ': лимит ' + rub(limit) + ', ' +
    (gap > 0n ? 'запас ' + rub(gap) : gap < 0n ? 'превышение ' + rub(-gap) : 'расход ровно на пределе')
}

export function ads83(rows: Econ82[], store: string): Insight[] {
  const period = rows.reduce((last, row) => row.period > last ? row.period : last, '')
  const current = new Map<string, Econ82[]>()
  for (const row of rows) {
    if (row.period !== period) continue
    const group = current.get(row.sku)
    if (group) group.push(row)
    else current.set(row.sku, [row])
  }
  return Array.from(current, ([sku, group]): Insight => {
    const scope = { store, sku, group: 'Разбор', title: 'Лимиты рекламы за период', amount: null }
    const refs = [...new Set(group.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (action: string): Insight => ({ ...scope, status: 'hold',
      detail: period + ' · Лимиты рекламы не рассчитаны.' + source, action })
    const { profit, ads, sales, reason } = group[0]
    if (group.length !== 1) return hold('Сверьте повторные строки SKU за период.')
    if (!refs.length || !period || !sku.trim() || !store.trim())
      return hold('Сверьте магазин, SKU, период и ссылку на строку отчёта.')
    if (reason || profit === null || !Number.isSafeInteger(profit))
      return hold(reason || 'Подтвердите вклад после себестоимости и расходов продавца.')
    if (ads === null || !Number.isSafeInteger(ads) || ads < 0)
      return hold('Подтвердите расходы на рекламу или явный ноль.')
    if (sales === null || !Number.isSafeInteger(sales) || sales <= 0)
      return hold('Для маржи 10% нужны положительные валовые продажи.')

    const spent = BigInt(ads)
    const zero = BigInt(profit) + spent
    // Round the required contribution up so a whole-kopeck budget never misses 10%.
    const ten = zero - (BigInt(sales) + 9n) / 10n
    return { ...scope, status: zero < 0n ? 'check' : 'model',
      detail: period + ' · Расход на рекламу: ' + rub(spent) + '. ' +
        threshold('До нулевого вклада', zero, spent) + '. ' +
        threshold('Для маржи 10% от продаж', ten, spent) +
        '. При неизменных продажах и прочих расходах. Это не оценка отдачи рекламы.' + source,
      action: zero < 0n ? 'Проверьте цену и затраты: отключения рекламы недостаточно.' :
        ten < 0n ? 'Для маржи 10% пересмотрите цену или другие расходы.' :
        'Сверьте бюджет кампаний с выбранным лимитом. Лимиты не складываются.' }
  })
}
