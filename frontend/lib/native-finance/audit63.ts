import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { verify62 } from './verify62'
import { normalize } from './normalize237'
import type { Context, Insight, Outcome } from './types250'

const names = { price: 'Цена', ads: 'Реклама', freight: 'Доставка' }
const key = (store: string, sku: string) => JSON.stringify([store, sku])

function adjacent(a: string, b: string): boolean {
  try {
    const span = normalize([a, b], [])
    return span.beforeDays === span.afterDays && Date.parse(b.slice(0, 10)) - Date.parse(a.slice(-10)) === 86400000
  } catch { return false }
}

export function audit63(ctx: Context): Insight[] {
  const result: Insight[] = []
  const latest = new Map(verify62(ctx).map(r => [key(r.store!, r.sku!), r]))
  const owners = new Map<string, Set<Context['entries'][number]>>()
  for (const e of ctx.entries) {
    const id = key(e.shop.id, e.row.item.sku)
    const rows = owners.get(id) ?? new Set()
    rows.add(e)
    owners.set(id, rows)
  }
  const seen = new Set<string>()
  for (const entry of ctx.entries) {
    const { shop, row, points, outcomes, choices } = entry
    const store = shop.id, sku = row.item.sku
    const id = key(store, sku)
    const check = latest.get(id)
    if (!check || seen.has(id)) continue
    seen.add(id)
    const scope = { group: 'Разбор', store, sku }
    const hold = (detail: string, action: string) => {
      result.push({ ...scope, title: 'Точность рекомендаций', status: 'hold', detail, action, amount: null })
    }
    if (!outcomes.length) {
      hold(check.detail, check.action)
      continue
    }

    // One chosen plan per period. A new, untested plan must not erase older checks.
    const periods = new Map<string, Outcome>()
    const selected = new Set(choices)
    const index = new Map(points.map((p, i) => [p.period, i]))
    const [previous, current] = shop.periods
    const end = points.length - 1
    let invalid = owners.get(id)?.size !== 1 ||
      ctx.shops.filter(s => s.id === store).length !== 1 || !ctx.shops.includes(shop) ||
      shop.profitBasis?.filter(item => item.sku === sku).length !== 1 || !shop.profitBasis.includes(row.item) ||
      !row.ready || row.item.direct || index.size !== points.length || points.length < 2 ||
      points[end]?.period !== current || points[end - 1]?.period !== previous ||
      points[end].contribution !== row.after || points[end - 1].contribution !== row.before ||
      points.some((p, i) => i > 0 && !adjacent(points[i - 1].period, p.period))
    for (const o of outcomes) {
      const i = index.get(o.period)
      const prior = periods.get(o.period)
      if (i === undefined || !i || !selected.has(points[i - 1].period) ||
          typeof o.expected !== 'bigint' || o.expected <= 0n || !Object.prototype.hasOwnProperty.call(names, o.kind) ||
          o.actual !== points[i].contribution - points[i - 1].contribution ||
          (o.period === current && check.status !== 'fact') ||
          (prior && (prior.kind !== o.kind || prior.expected !== o.expected || prior.actual !== o.actual))) {
        invalid = true
        break
      }
      periods.set(o.period, o)
    }
    if (invalid) {
      hold('Выбор, периоды или вклад товара не совпадают.', 'Сверьте журнал решений с отчётами по SKU.')
      continue
    }

    for (const kind of ['price', 'ads', 'freight'] as const) {
      const history = [...periods.values()].filter(o => o.kind === kind)
      if (!history.length) continue
      let absolute = 0n, growth = 0, reached = 0
      for (const { expected, actual } of history) {
        absolute += actual < expected ? expected - actual : actual - expected
        if (actual > 0n) growth++
        if (actual >= expected) reached++
      }
      const n = history.length
      const error = round(absolute, BigInt(n))
      result.push({ ...scope, title: names[kind] + ' · ошибка прогноза', status: 'fact', amount: error,
        detail: `Проверок: ${n}. Средняя абсолютная ошибка: ${rub(error)}. Прогноз достигнут: ${reached} из ${n}.`,
        action: 'Сверьте прогноз с изменением вклада. Ошибка не является суммой потерь.' })
      result.push({ ...scope, title: names[kind] + ' · повторяемость', status: n < 2 ? 'hold' : 'check', amount: null,
        detail: `Рост вклада: ${growth} из ${n}. ` + (n < 2 ? 'Одной проверки недостаточно.' :
          growth === n ? 'Рост повторился.' : 'Рост наблюдался не каждый раз.') + ' Причина не установлена.',
        action: n < 2 ? 'Сверьте следующий независимый выбор того же действия.' :
          'До повтора сравните спрос, наличие и расходы в проверенных периодах.' })
    }
  }
  return result
}
