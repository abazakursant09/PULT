import type { Row70 } from './input70'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision } from './money'

function span(period: string) {
  if (!/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(period)) return null
  const [start, end] = period.split('/').map(Date.parse)
  if (!(start <= end) || [start, end].map(t => new Date(t).toISOString().slice(0, 10)).join('/') !== period) return null
  return { start, end, length: end - start }
}

export function ads70(rows: Row70[]): Insight[] {
  const result: Insight[] = []
  const key = (r: Row70) => JSON.stringify([r.market, r.store, r.sku, r.period])
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1)

  for (const row of rows) {
    const { store, sku, period, net, ads } = row
    const id = key(row)
    const count = counts.get(id)
    if (!count) continue
    counts.delete(id)
    const scope = { store, sku, group: 'Реклама', title: 'Вклад после рекламы и без неё' }
    const hold = (detail: string, action: string) => result.push({
      ...scope, status: 'hold', amount: null, detail, action,
    })
    const current = span(period)
    if (count !== 1 || !current || !store.trim() || !sku.trim() || !row.market.trim() ||
        row.missing.length || typeof net !== 'bigint' || typeof ads !== 'bigint' || ads < 0n) {
      hold('Не подтверждены данные текущего периода.',
        row.missing.length ? 'Сверьте: ' + row.missing.join('; ') + '.' :
          'Сверьте период, вклад и расход на рекламу. Исключите повтор SKU.')
      continue
    }
    if (ads === 0n) continue

    let total = 0n, controls = 0n, previousEnd = -Infinity
    let conflict = false
    for (const past of row.past) {
      const range = span(past.period)
      if (!range || range.start <= previousEnd || range.end >= current.start) {
        conflict = true
        break
      }
      previousEnd = range.end
      if (range.length !== current.length || past.ads !== 0n || typeof past.net !== 'bigint' ||
          !Number.isSafeInteger(past.qty) || past.qty <= 0 || typeof past.sales !== 'bigint' || past.sales <= 0n) continue
      total += past.net
      controls++
    }
    if (conflict || !controls) {
      hold(conflict ? 'Периоды пересекаются или нарушен порядок дат.' : 'Нет сопоставимого периода без рекламы.',
        'Добавьте непересекающиеся периоды той же длины с продажами, вкладом и подтверждённым нулём рекламных расходов.')
      continue
    }
    // Both sides are period contributions after expenses. Do not subtract ads twice.
    const baseline = roundDriverDivision(total, controls)
    const delta = net - baseline
    result.push({ ...scope, status: 'fact', amount: delta,
      detail: period + ': вклад после рекламы ' + rub(net) + ' при расходе ' + rub(ads) +
        '. Средний вклад без рекламы (' + controls + ' пер.) — ' + rub(baseline) +
        '. Разница ' + rub(delta, true) + '. Это не доказанный эффект кампании.',
      action: 'Сверьте цены, наличие и сезонность. Для оценки рекламы сравните выкупы с контрольной группой.',
    })
  }
  return result
}
