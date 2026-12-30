import type { PulseLine, PulseShop } from './types'
import type { Metric236 } from './types236'

type Cost = 'delivery' | 'ads'
const day = 86_400_000
const logistics = new Set(['логистика', 'обратная логистика', 'логистика - отмена начисления',
  'обратная логистика - отмена начисления'])
const advertising = new Set(['Реклама', 'Трафареты', 'Вывод в топ', 'Оплата за клик',
  'Оплата за заказ', 'Продвижение с оплатой за клик', 'Продвижение с оплатой за заказ',
  'Продвижение товаров', 'Медийная реклама', 'Баннеры'])

function span(period: string) {
  if (typeof period !== 'string' || !/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(period)) return
  const [start, end] = period.split('/').map(Date.parse)
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end ||
      [start, end].map(t => new Date(t).toISOString().slice(0, 10)).join('/') !== period) return
  return { start, end, days: (end - start) / day + 1 }
}

function valid(n: number): boolean {
  return Number.isSafeInteger(n) && n >= 0
}

// Each point is a window ending at period, newest first (owner_pulse.digest).
function linked(line: PulseLine, periods: string[], days: number) {
  const p = line.points
  if (!Array.isArray(p) || p.length < 2 || !Array.isArray(line.basis) ||
      (line.basis[0] === 'matched' && line.basis[1] !== days) ||
      typeof line.ref !== 'string' || !line.ref.trim()) return
  if (p[0]?.period !== periods[1] || p[1]?.period !== periods[0] ||
      !p.every(x => x && valid(x.before) && valid(x.after)) ||
      new Set(p.map(x => x.period)).size !== p.length || p[1].after !== p[0].before) return
  const { before, after } = p[0]
  if ((line.before != null && line.before !== before) || (line.after != null && line.after !== after)) return
  return { before, after }
}

// Ozon compact_pair buckets are signed kopecks, not rates or individual payments.
function saved(raw: unknown, start: number, days: number): Partial<Record<Cost, number>> | undefined {
  if (!raw || typeof raw !== 'object') return
  const doc = raw as Record<string, unknown>
  const date = new Date(start)
  if (date.getUTCDate() !== 1 || doc.month !== date.toISOString().slice(0, 10) ||
      doc.days !== days || days > 31 || !Array.isArray(doc.result) ||
      new Date(start + (days - 1) * day).getUTCMonth() !== date.getUTCMonth()) return
  const sums: Partial<Record<Cost, number>> = {}
  const seen = new Set<string>()
  for (const row of doc.result) {
    if (!Array.isArray(row) || row.length !== 9) return
    const [week, label, sku, qty, cents, source, article, name, count] = row
    if (!Number.isInteger(week) || week < 1 || week > days || (week - 1) % 7 ||
        typeof label !== 'string' || !label.trim() || !Number.isSafeInteger(qty) ||
        !Number.isSafeInteger(cents) || source !== null || !valid(count) || !count ||
        ![sku, article, name].every(v => v === null || typeof v === 'string')) return
    const bucket = JSON.stringify([week, label, sku, article, name])
    if (seen.has(bucket)) return
    seen.add(bucket)
    const key = logistics.has(label.trim().toLowerCase()) ? 'delivery' : advertising.has(label) ? 'ads' : null
    if (!key) continue
    const total = (sums[key] ?? 0) - cents
    if (!Number.isSafeInteger(total)) return
    sums[key] = total
  }
  return sums
}

export function history(shop: PulseShop): Metric236[] {
  if (shop.profitBasis?.length || !Array.isArray(shop.lines) ||
      !Array.isArray(shop.periods) || shop.periods.length !== 2) return []
  const [a, b] = shop.periods.map(span)
  if (!a || !b || a.end + day !== b.start || a.days !== b.days) return []
  const pair = shop.analysisPair
  const compact = shop.market === 'ozon' && Array.isArray(pair) && pair.length === 2
    ? [saved(pair[0], a.start, a.days), saved(pair[1], b.start, b.days)] : []
  const result: Metric236[] = []
  for (const key of ['delivery', 'ads'] as const) {
    const code = key === 'delivery' ? 'delivery' : 'ads:net'
    const lines = shop.lines.filter(l => l?.key === code)
    if (lines.length > 1 || (key === 'ads' && shop.lines.some(l =>
      typeof l?.key === 'string' && l.key.startsWith('ads:') && l.key !== code))) continue
    const line = lines[0]
    if (line && line.before != null && line.after != null) continue
    const points = line && linked(line, shop.periods, a.days)
    const old = compact[0]?.[key], recent = compact[1]?.[key]
    if (points && ((old != null && old !== points.before) || (recent != null && recent !== points.after))) continue
    // Never repair a broken chain with an unrelated aggregate.
    const before = line ? points?.before : old
    const after = line ? points?.after : recent
    if (before == null || after == null || !valid(before) || !valid(after)) continue
    result.push({ key, label: key === 'delivery' ? 'Логистика' : 'Реклама', before, after,
      direction: 'up', ref: (line ? line.ref : 'Сохранённые начисления Ozon') + ' · ' + shop.periods.join(' → ') })
  }
  return result
}
