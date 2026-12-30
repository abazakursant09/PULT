import type { Row70 } from './input70'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'

function baseline(row: Row70): bigint | null {
  if (typeof row.previous === 'bigint') return row.previous
  const last = row.past[row.past.length - 1]
  if (!last || typeof last.net !== 'bigint' || row.past[row.past.length - 2]?.period === last.period) return null
  try {
    const { beforeDays, afterDays } = normalize([last.period, row.period], [])
    const gap = Date.parse(row.period.slice(0, 10)) - Date.parse(last.period.slice(-10))
    return beforeDays === afterDays && gap === 86400000 ? last.net : null
  } catch {
    return null
  }
}

export function drag70(rows: Row70[]): Insight[] {
  const losses: Insight[] = [], drops: Insight[] = [], incomplete: Insight[] = []
  const unique = new Map<string, Row70>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    const key = JSON.stringify([row.market, row.store, row.sku, row.period])
    if (unique.has(key)) duplicates.add(key)
    else unique.set(key, row)
  }
  for (const [key, row] of unique) {
    const { store, sku, period, net, missing } = row
    const base = { store, sku, group: 'Разбор' }
    if (duplicates.has(key) || !store.trim() || !sku.trim() || !period.trim() ||
        typeof net !== 'bigint' || missing.length) {
      incomplete.push({ ...base, title: 'Вклад не подтверждён', status: 'hold', amount: null,
        detail: duplicates.has(key) ? 'Несколько строк SKU за один период.' :
          missing.join('; ') || 'Нет полного расчёта вклада по товару.',
        action: 'Сверьте SKU, себестоимость и удержания. В рейтинг не включён.' })
      continue
    }
    const before = baseline(row)
    const delta = before === null ? null : net - before
    const loss = net < 0n
    if (!loss && (delta === null || delta >= 0n)) continue
    // Rank losses by current contribution and other declines by change, never by their sum.
    const card: Insight = { ...base, status: 'fact', amount: loss ? net : delta,
      title: loss ? 'Отрицательный вклад' : 'Вклад снизился без убытка',
      detail: `${period} · ${sku}. Вклад ${rub(net)}. ` +
        (delta === null ? 'Нет сопоставимого прошлого вклада.' :
          `Было ${rub(before!)}. Изменение ${rub(delta, true)}.`),
      action: loss ? 'Проверьте цену и расходы до следующей закупки.' :
        'Сравните объём продаж и расходы на единицу за оба периода.' }
    if (loss) losses.push(card)
    else drops.push(card)
  }
  const worstFirst = (a: Insight, b: Insight) => a.amount === b.amount ? 0 : a.amount! < b.amount! ? -1 : 1
  return [...losses.sort(worstFirst), ...drops.sort(worstFirst), ...incomplete]
}
