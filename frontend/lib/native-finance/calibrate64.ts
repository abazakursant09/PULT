import { audit63 } from './audit63'
import { budget } from './budget239'
import { freight } from './freight239'
import { price } from './price239'
import { guard } from './guard240'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Choice } from './types239'
import type { Context, Entry, Insight } from './types250'

const names = { freight: 'Доставка', ads: 'Реклама', price: 'Цена' }
const key = (e: Entry) => JSON.stringify([e.shop.id, e.row.item.sku])

export function calibrate64(ctx: Context): Insight[] {
  // Freeze the history at the last closed period, before checking or fitting it.
  const entries = [...new Set(ctx.entries)].map(e => {
    const cutoff = e.shop.periods[1]
    return { ...e, points: e.points.filter(p => p.period <= cutoff),
      choices: e.choices?.filter(p => p <= cutoff),
      outcomes: e.outcomes.filter(o => o.period <= cutoff) }
  })
  const verified = new Set(audit63({ ...ctx, entries }).filter(r => r.status === 'fact')
    .map(r => JSON.stringify([r.store, r.sku])))
  const seen = new Set<string>()
  const result: Insight[] = []
  for (const e of entries) {
    const { shop, row, outcomes } = e
    const id = key(e)
    if (seen.has(id)) continue
    seen.add(id)
    const scope = { group: 'Разбор', store: shop.id, sku: row.item.sku }
    const hold = (detail: string) => result.push({ ...scope, title: 'Поправка к прогнозу',
      status: 'hold', amount: null, detail,
      action: 'Сверьте выбранное действие и вклад за следующий полный период по этому SKU.' })
    if (!verified.has(id) || shop.partial?.rows.some(r => r.sku === row.item.sku)) {
      hold('Нет однозначно подтверждённой истории решений.')
      continue
    }

    // journal241 stores one selected action per period. Proposals are not observations.
    const history = [...new Map(outcomes.map(o => [o.period, o])).values()]
    const options = [price(row), freight(row), budget(row)].filter((o): o is Choice => o !== null)
    const { list } = guard(shop, row, options)
    if (!list.length) {
      hold('Нет текущего сценария для сравнения с историей.')
      continue
    }
    for (const { model, base } of list) {
      const observations = history.filter(o => o.kind === model.kind)
      const n = observations.length
      const name = names[model.kind]
      if (n < 2) {
        hold(name + ': проверок ' + n + ' из необходимых двух. Ошибки других действий не учитываем.')
        continue
      }
      const bias = round(observations.reduce((sum, o) => sum + o.actual - o.expected, 0n), BigInt(n))
      const adjusted = base + bias
      result.push({ ...scope, title: name + ' · прогноз на следующий период', status: 'model', amount: adjusted,
        detail: `На ${model.qty} ед.: ${rub(base, true)} → ${rub(adjusted, true)}. Среднее отклонение факта от прогноза: ${rub(bias, true)}. Сверок: ${n}.`,
        action: adjusted <= 0n ? 'Не закладывайте рост вклада. Проверьте условия до повтора.' :
          'Сверьте результат за следующий равный период. Влияние действия не доказано.' })
    }
  }
  return result
}
