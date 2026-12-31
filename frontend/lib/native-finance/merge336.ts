import { formatDriverMoney as rub } from './money'
import type { PulseLine } from './types'
import type { Context, Insight } from './types250'

const day = 86400000
function span(period: string) {
  if (typeof period !== 'string' || !/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return null
  const [start, end] = period.split('/').map(Date.parse)
  if (!(start <= end) || [start, end].map(n => new Date(n).toISOString().slice(0, 10)).join('/') !== period) return null
  return { start, end, period }
}

// A point ends at its named period. Shared endpoints carry one amount, not two.
function amounts(line: PulseLine, periods: string[]) {
  const result = new Map<string, bigint>()
  const points = line.points ?? []
  const [before, after] = periods
  if (points.length && points[0].period !== after) return null
  if (points.length > 1 && points[1].period !== before) return null
  const old = line.before ?? points[0]?.before
  const now = line.after ?? points[0]?.after
  if (![old, now].every(Number.isSafeInteger)) return null
  result.set(before, BigInt(old))
  result.set(after, BigInt(now))
  for (const [i, point] of points.entries()) {
    const range = span(point.period)
    if (!range || !Number.isSafeInteger(point.before) || !Number.isSafeInteger(point.after)) return null
    if (line.basis?.[0] === 'matched' && line.basis[1] !== (range.end - range.start) / day + 1) return null
    if (i === 0 && (point.before !== old || point.after !== now)) return null
    if (i && (points[i - 1].before !== point.after || point.period >= points[i - 1].period)) return null
    result.set(point.period, BigInt(point.after))
  }
  return result
}

export function merge336(ctx: Context): Insight[] {
  const issues: Insight[] = []
  for (const shop of ctx.shops) {
    if (!shop.lines.length) continue
    const report = (title: string, detail: string, action: string, amount: bigint | null = null) => {
      issues.push({ group: 'Разбор', store: shop.id, title, detail, action, amount,
        status: amount === null ? 'hold' : 'check' })
    }
    const keys = new Set<string>(), duplicates = new Set<string>(), missing = new Set<string>()
    const dates = new Set(shop.periods)
    const blocked = new Set<string>()
    for (const line of shop.lines) {
      if (!line.ref?.trim()) missing.add(line.key)
      const local = new Set<string>()
      for (const point of line.points ?? []) {
        if (local.has(point.period)) duplicates.add(line.key + ' · ' + point.period)
        local.add(point.period)
        dates.add(point.period)
      }
      if (keys.has(line.key)) duplicates.add(line.key)
      if (keys.has(line.key) || local.size !== (line.points?.length ?? 0)) blocked.add(line.key)
      keys.add(line.key)
    }
    if (missing.size) report('Нет ссылки на источник', [...missing].join(', '),
      'Укажите отчёт, лист и строку для проверки начислений.')
    if (duplicates.size) report('Повтор статьи или периода', [...duplicates].join('; '),
      'Сверьте первичные строки и оставьте одну подтверждённую версию каждого итога.')

    const ranges = [...dates].map(span).filter((x): x is NonNullable<typeof x> => !!x)
      .sort((a, b) => a.start - b.start)
    if (ranges.length !== dates.size || shop.periods.length !== 2 || shop.periods[0] >= shop.periods[1]) {
      report('Периоды нельзя суммировать', shop.periods.join(' · '),
        'Проверьте даты и порядок двух разных отчётных периодов.')
      continue
    }
    const overlap = ranges.findIndex((range, i) => i > 0 && range.start <= ranges[i - 1].end)
    if (overlap > 0) {
      report('Периоды пересекаются', ranges[overlap - 1].period + ' и ' + ranges[overlap].period,
        'Разделите отчёты по датам без общих дней, иначе возможен двойной учёт.')
      continue
    }

    const values = new Map<string, Map<string, bigint>>()
    for (const line of shop.lines) {
      if (blocked.has(line.key)) continue
      const series = amounts(line, shop.periods)
      if (!series) {
        report('Суммы нельзя связать по периодам', line.title + ' · ' + (line.ref || line.key),
          'Сверьте суммы до и после на стыке периодов, их даты и длительность.')
      } else values.set(line.key, series)
    }
    const net = values.get('ads:net')
    const parts = shop.lines.filter(l => /^ads:.+/.test(l.key) && l.key !== 'ads:net')
    if (!net || !parts.length || missing.has('ads:net') ||
        parts.some(l => !values.has(l.key) || missing.has(l.key))) continue
    const refs = [...new Set(shop.lines.filter(l => l.key.startsWith('ads:')).map(l => l.ref))]
    for (const [period, total] of net) {
      if (parts.some(l => !values.get(l.key)!.has(period))) continue
      const sum = parts.reduce((n, l) => n + values.get(l.key)!.get(period)!, 0n)
      if (sum !== total) report('Реклама: итог не совпадает с детализацией',
        period + ': итог ' + rub(total) + ', сумма статей ' + rub(sum) + '. ' + refs.join('; '),
        'Проверьте полноту статей и корректировки. Не складывайте детализацию с итогом.',
        sum > total ? sum - total : total - sum)
    }
  }
  return issues
}
