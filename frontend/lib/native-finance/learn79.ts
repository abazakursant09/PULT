import { formatDriverMoney as rub } from './money'
import type { Decision79, Plan79 } from './business79'
import type { Insight } from './types250'

function source(values: string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

function comparison(plan: bigint, actual: bigint, expected: bigint, profit: bigint) {
  const diff = actual - plan
  return 'План → факт: ' + plan + ' → ' + actual + ' шт. (' + (diff > 0n ? '+' : '') + diff +
    '). Прибыль: ' + rub(expected) + ' → ' + rub(profit) + '. Отклонение: ' + rub(profit - expected, true) + '.'
}

function scenario(row: Decision79, diff: bigint) {
  const forecast = BigInt(row.forecast)
  if (!row.pastPlan)
    return 'Прогноз ' + forecast + ' шт. оставьте без изменения: при нулевом плане нет базы для процентной поправки.'
  // One observation: shrink the relative miss and round the adjustment towards zero.
  const limit = forecast / 10n
  const step = forecast * diff / (4n * BigInt(row.pastPlan))
  const change = step > limit ? limit : step < -limit ? -limit : step
  return 'Для проверки: прогноз ' + forecast + ' → ' + (forecast + change) +
    ' шт. Четверть относительного отклонения, до 10% прогноза, без округления вверх. ' +
    'Сверьте наличие и акции. Поправка не применена.'
}

export function learn79(plan: Plan79, rows: Decision79[]): Insight[] {
  if (!rows.length || !plan.lanes.length) return []
  let planned = 0n, sold = 0n, expected = 0n, profit = 0n, absolute = 0n
  const lines = rows.map((row): Insight => {
    const p = BigInt(row.pastPlan), a = BigInt(row.pastActual)
    const e = BigInt(row.expectedProfit), f = BigInt(row.pastProfit)
    planned += p
    sold += a
    expected += e
    profit += f
    absolute += a < p ? p - a : a - p
    return { store: row.store, sku: row.sku, group: 'Разбор', status: 'fact',
      title: row.market + ' · сверка по SKU ' + row.sku, amount: f - e,
      detail: comparison(p, a, e, f) + source(row.refs),
      action: scenario(row, a - p) }
  })
  return [{ store: plan.lanes[0].store, group: 'Разбор', status: 'fact',
    title: 'Итог завершённого цикла', amount: profit - expected,
    detail: comparison(planned, sold, expected, profit) +
      ' Сумма абсолютных отклонений по SKU: ' + absolute + ' шт.' + source(rows.flatMap(r => r.refs)),
    action: 'Не прибавляйте строки к итогу. Причина отклонений не установлена. План закупок не изменён.' },
    ...lines]
}
