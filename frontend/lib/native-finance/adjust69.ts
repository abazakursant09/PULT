import type { Item68, Saved68 } from './input68'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'
import { verify68 } from './verify68'

export function adjust69(rows: Item68[], saved: Saved68[]): { rows: Insight[]; adjusted: Item68[] } {
  const adjusted = rows.map(row => ({ ...row, missing: [...row.missing] }))
  const insights: Insight[] = []
  const key = (store: string, sku: string, start: number, end: number) =>
    JSON.stringify([store, sku, start, end])
  const windows = new Map<string, Item68[]>()
  for (const row of adjusted) {
    const [start, end] = row.period.split('/').map(Date.parse)
    const id = key(row.store, row.sku, start, end)
    const matches = windows.get(id) ?? []
    matches.push(row)
    windows.set(id, matches)
  }

  // Keep all versions together so verify68 can reject conflicts and duplicate facts.
  const plans = new Map<string, Saved68[]>()
  for (const plan of saved) {
    const id = JSON.stringify([plan.store, plan.sku, plan.period])
    const versions = plans.get(id) ?? []
    versions.push(plan)
    plans.set(id, versions)
  }
  for (const versions of plans.values()) {
    const { store, sku, period, gain } = versions[0]
    const [start, end] = period.split('/').map(Date.parse)
    const next = end + 86400000
    const matches = windows.get(key(store, sku, next, next + (end - start))) ?? []
    const [check] = verify68(matches, versions)
    if (check.status !== 'fact' || check.amount === null || matches.length !== 1) continue
    const item = matches[0]
    const gap = check.amount
    const stress = gain + (gap < 0n ? gap : 0n)
    insights.push({
      store, sku, group: 'Разбор', status: 'model', amount: stress,
      title: 'Стресс-сценарий следующего цикла',
      detail: `План ${rub(gain)}, факт за ${item.period} — ${rub(item.net!)}. Ошибка (факт − план): ${rub(gap, true)}. ` +
        `План + мин(0, ошибка) = ${rub(stress)}. ` +
        (gap < 0n ? 'Недобор уже в факте.' : 'Превышение плана не закладываем.'),
      action: 'Проверьте закупку при том же объёме и цене. Это сценарий, не прогноз.',
    })
    item.net = stress
  }
  return { rows: insights, adjusted }
}
