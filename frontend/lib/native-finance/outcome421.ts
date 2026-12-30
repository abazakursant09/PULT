import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight, Point } from './types250'

const names = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }
const fields = ['sales', 'refunds', 'fee', 'delivery', 'ads', 'other'] as const
const labels = ['продажи', 'возвраты', 'комиссию', 'доставку', 'рекламу', 'прочие расходы']
const abs = (n: bigint) => n < 0n ? -n : n

function firstCheck(a: Point, b: Point, gap: bigint): string {
  if (![a, b].every(p => fields.every(k => Number.isSafeInteger(p[k])) &&
      Number.isSafeInteger(p.qty) && p.qty >= 0)) {
    return 'Сначала сверьте количество и суммы строк в копейках.'
  }
  // Refunds are already signed. Increases in expense columns reduce contribution.
  const changes = fields.map((key, i) => ({
    label: labels[i], delta: (BigInt(b[key]) - BigInt(a[key])) * (i < 2 ? 1n : -1n),
  }))
  if (typeof a.cost === 'bigint' && typeof b.cost === 'bigint') {
    changes.push({ label: 'себестоимость проданных единиц',
      delta: a.cost * BigInt(a.qty) - b.cost * BigInt(b.qty) })
  }
  const changed = changes.filter(c => c.delta !== 0n)
  const aligned = changed.filter(c => gap === 0n || (c.delta > 0n) === (gap > 0n))
  const candidates = aligned.length ? aligned : changed
  if (!candidates.length) return 'Сверьте себестоимость и состав строк в обоих отчётах.'
  const first = candidates.reduce((x, y) => abs(y.delta) > abs(x.delta) ? y : x)
  return `Сначала сверьте ${first.label}: изменение со знаком для вклада ${rub(first.delta, true)}.` +
    (a.cost == null || b.cost == null ? ' Себестоимость сопоставлена не полностью.' : '')
}

function reconcile({ shop, row, outcomes, points }: Entry, duplicate: boolean): Insight {
  const scope = { group: 'Разбор', store: shop.id, sku: row.item.sku }
  const hold = (detail: string): Insight => ({
    ...scope, title: 'Сверка последнего действия', status: 'hold', amount: null, detail,
    action: 'Сверьте выбранное действие и две соседние строки истории по этому SKU.',
  })
  if (duplicate || !row.ready || row.item.direct) return hold('Нет единственной подтверждённой строки товара.')
  const last = outcomes.reduce((x, y) => x.period > y.period ? x : y)
  if (new Set(outcomes.map(o => o.period)).size !== outcomes.length ||
      new Set(points.map(p => p.period)).size !== points.length) {
    return hold('Повтор периода в действиях или истории вклада.')
  }
  const i = points.findIndex(p => p.period === last.period)
  if (i < 1) return hold(`Нет пары периодов для результата за ${last.period}.`)
  const a = points[i - 1], b = points[i]
  try {
    const span = normalize([a.period, b.period], [])
    if (span.beforeDays !== span.afterDays ||
        Date.parse(b.period.slice(0, 10)) - Date.parse(a.period.slice(-10)) !== 86400000) {
      return hold('Периоды разной длины или между ними есть пропуск.')
    }
  } catch {
    return hold('Проверьте даты и порядок периодов.')
  }
  if (typeof last.expected !== 'bigint' || typeof last.actual !== 'bigint' ||
      typeof a.contribution !== 'bigint' || typeof b.contribution !== 'bigint' ||
      b.contribution - a.contribution !== last.actual) {
    return hold('Факт не подтверждён разницей вкладов до копейки.')
  }
  const gap = last.actual - last.expected
  const verdict = gap < 0n ? 'Недобор' : gap > 0n ? 'Превышение плана' : 'План выполнен точно'
  return {
    ...scope, title: `${names[last.kind]} · ${verdict}`, amount: gap, status: gap < 0n ? 'check' : 'fact',
    detail: `${a.period} → ${b.period}. Изменение вклада: план ${rub(last.expected, true)}, факт ${rub(last.actual, true)}, отклонение ${rub(gap, true)}. Это не доказывает эффект действия.`,
    action: firstCheck(a, b, gap),
  }
}

export function outcome421(ctx: Context): Insight[] {
  const entries = new Map<string, Entry>()
  const duplicates = new Set<string>()
  for (const entry of ctx.entries) {
    const { shop, row } = entry
    const key = JSON.stringify([shop.market, shop.id, row.item.sku, row.item.unit])
    if (entries.has(key)) duplicates.add(key)
    if (!entries.has(key) || entry.outcomes.length) entries.set(key, entry)
  }
  const result: Insight[] = []
  for (const [key, entry] of entries) {
    if (entry.outcomes.length) result.push(reconcile(entry, duplicates.has(key)))
  }
  return result
}
