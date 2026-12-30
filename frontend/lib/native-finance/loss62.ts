import { formatDriverMoney as rub } from './money'
import { waterfall401 } from './waterfall401'
import type { Context, Insight } from './types250'

export function loss62(ctx: Context): Insight[] {
  const key = (store?: string, sku?: string) => JSON.stringify([store, sku])
  const rows = new Map(ctx.entries.map(({ shop, row }) => [key(shop.id, row.item.sku), row]))
  const result: Insight[] = []
  // Reuse the period, cost, refund and component reconciliation, including ties.
  for (const finding of waterfall401(ctx)) {
    const row = rows.get(key(finding.store, finding.sku))
    if (!row || finding.status !== 'fact' || finding.amount === null) {
      result.push(finding)
      continue
    }
    const amount = row.after - row.before
    result.push({
      ...finding, amount,
      title: `SKU ${finding.sku}: вклад снизился на ${rub(-amount)}`,
      detail: `Вклад: ${rub(row.before)} → ${rub(row.after)}. ${finding.title} (${rub(finding.amount)} на статью).`,
    })
  }
  return result
}
