import { review } from './director'
import { guard } from './guard240'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import type { Entry, Context, Insight, Point } from './types250'

function valid(p: Point) {
  return p.refunds === 0 && p.qty > 0 && p.sales > 0 &&
    [p.qty, p.sales, p.fee, p.ads, p.delivery, p.other].every(n => Number.isSafeInteger(n) && n >= 0)
}

function adjacent(a: Point, b: Point) {
  if (!valid(a) || !valid(b)) return false
  try {
    const { beforeDays, afterDays } = normalize([a.period, b.period], [])
    return beforeDays === afterDays && Date.parse(b.period.slice(0, 10)) - Date.parse(a.period.slice(-10)) === 86400000
  } catch {
    return false
  }
}

function history({ points, outcomes, shop }: Entry, kind: string, ceiling: bigint): string {
  const days = normalize(shop.periods, []).afterDays
  const byPeriod = new Map(points.map((p, i) => [p.period, i]))
  const seen = new Set<string>()
  const changes = new Map<string, bigint>()
  for (const o of outcomes) {
    if (o.kind !== kind) continue
    if (seen.has(o.period)) {
      changes.delete(o.period)
      continue
    }
    seen.add(o.period)
    const i = byPeriod.get(o.period)
    if (!i || o.expected <= 0n || o.period > shop.periods[1] || !adjacent(points[i - 1], points[i])) continue
    if (normalize([points[i - 1].period, o.period], []).afterDays !== days) continue
    if (o.actual === points[i].contribution - points[i - 1].contribution) changes.set(o.period, o.actual)
  }
  if (changes.size < 3) return 'Для оценки нужны 3 сверенных исхода этого действия; есть ' + changes.size + '.'
  const mean = round([...changes.values()].reduce((a, b) => a + b, 0n), BigInt(changes.size))
  return 'Исторический ориентир по ' + changes.size + ' исходам: ' +
    rub(mean > ceiling ? ceiling : mean, true) + ' (среднее изменение вклада, не выше потолка). Причинность не установлена.'
}

function pick(entry: Entry): Insight | null {
  const { shop, row, points } = entry
  if (points.length < 3 || !row.ready || row.item.direct || row.item.net !== false ||
      row.cost == null || row.item.pair.length !== 2) return null
  const [a, b, c] = points.slice(-3)
  if (!adjacent(a, b) || !adjacent(b, c) || b.period !== shop.periods[0] || c.period !== shop.periods[1] ||
      b.contribution !== row.before || c.contribution !== row.after) return null
  const keys = ['sales', 'qty', 'delivery', 'ads', 'refunds', 'fee', 'other'] as const
  if ([b, c].some((p, i) => keys.some(k => p[k] !== row.item.pair[i][k]))) return null
  const choices = (review({ ...row, factors: {} })?.options ?? []).flatMap(o => {
    if (o.kind === 'price') return []
    const k = o.kind
    if (BigInt(a[k]) * BigInt(b.qty) >= BigInt(b[k]) * BigInt(a.qty)) return []
    return [{ ...o, kind: k === 'delivery' ? 'freight' as const : 'ads' as const, detail: '' }]
  })
  const list = guard(shop, row, choices).list.filter(s => s.threshold !== null)
  list.sort((x, y) => x.low === y.low ? (x.base === y.base ? 0 : x.base > y.base ? -1 : 1) :
    x.low > y.low ? -1 : 1)
  const best = list[0]
  if (!best) return null
  const { model, base, low, threshold } = best
  const ads = model.kind === 'ads'
  const floor = low < 0n ? low : 0n
  return {
    group: 'Действия', store: shop.id, sku: row.item.sku, status: 'model', amount: base,
    title: ads ? 'Проверить снижение расходов на рекламу' : 'Проверить снижение расходов на доставку',
    detail: 'Расход на выкуп рос два периода подряд. При прежнем уровне на единицу и ' + c.qty +
      ' выкупах расходы составят ' + rub(model.target) + '. Верхняя граница экономии: ' + rub(base) +
      '. При потере одного выкупа изменение вклада: ' + rub(low, true) + '. Нижний сценарий: ' +
      rub(floor, true) + '. Гарантии нет, при большем падении возможны потери. ' + history(entry, model.kind, base),
    action: (ads ? 'Проверьте лимит кампании' : 'Сверьте условия доставки с прошлым периодом') +
      '. За такой же период отмените тест, если выкупов меньше ' + threshold +
      ' или вклад ниже ' + rub(row.after) + '. Не меняйте одновременно цену.'
  }
}

export function action411(ctx: Context): Insight[] {
  const unique = new Map<string, Entry | null>()
  for (const e of ctx.entries) {
    const key = JSON.stringify([e.shop.id, e.row.item.sku])
    unique.set(key, unique.has(key) ? null : e)
  }
  const result: Insight[] = []
  for (const entry of unique.values()) {
    const card = entry && pick(entry)
    if (card) result.push(card)
  }
  return result
}
