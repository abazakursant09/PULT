import { loss62 } from './loss62'
import { formatDriverMoney as rub } from './money'
import type { Context, Entry, Insight } from './types250'

export function recover63(ctx: Context): Insight[] {
  // loss62 keys rows by store and SKU. Keep identical store IDs on different markets apart.
  const markets = new Map<string, Entry[]>()
  for (const entry of ctx.entries) {
    const entries = markets.get(entry.shop.market) ?? []
    entries.push(entry)
    markets.set(entry.shop.market, entries)
  }
  const plans: Insight[] = []
  for (const entries of markets.values()) {
    const key = (store?: string, sku?: string) => JSON.stringify([store, sku])
    const bySku = new Map(entries.map(e => [key(e.shop.id, e.row.item.sku), e]))
    for (const loss of loss62({ ...ctx, entries })) {
      const entry = bySku.get(key(loss.store, loss.sku))
      if (!entry) continue
      const { shop, row } = entry
      const scope = { group: 'План', store: shop.id, sku: row.item.sku }
      if (loss.status !== 'fact' || loss.amount === null) {
        plans.push({ ...loss, ...scope, status: 'hold', amount: null,
          title: `SKU ${row.item.sku}: сначала сверить падение` })
        continue
      }
      const goal = row.before > 0n ? row.before : 0n
      const gap = goal - row.after
      const stage = row.before < 0n
        ? `Прежний вклад тоже отрицательный. До нуля нужно ${rub(gap)}.`
        : `Верните вклад к ${rub(goal)} за период. Нужно прибавить ${rub(gap)}.`
      plans.push({
        ...scope, status: 'model', amount: gap,
        title: `${row.item.sku}: план восстановления`,
        detail: `${shop.periods.join(' → ')}. ${loss.detail}`,
        action: `1. ${loss.action} 2. Измените одно условие. ${stage} Это цель, не прогноз. ` +
          `3. За следующий полный период той же длины сверьте вклад с целью и числом продаж. ` +
          `Если вклад ниже ${rub(row.after)}, приостановите тест и проверьте расходы.`,
      })
    }
  }
  return plans
}
