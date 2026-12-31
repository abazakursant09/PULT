import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { normalize } from './normalize237'
import type { Context, Insight } from './types250'

function share(cost: bigint, sales: bigint): string {
  const bp = round(cost * 10000n, sales)
  return String(bp / 100n) + ',' + String(bp % 100n).padStart(2, '0') + '%'
}

const labels = { delivery: 'Доставка', ads: 'Реклама' }

export function growth62(ctx: Context): Insight[] {
  const result: Insight[] = []
  const stores = new Map<string, number>()
  for (const shop of ctx.shops) stores.set(shop.id, (stores.get(shop.id) ?? 0) + 1)
  const entries = new Map<string, Context['entries']>()
  for (const entry of ctx.entries) {
    const list = entries.get(entry.shop.id) ?? []
    list.push(entry)
    entries.set(entry.shop.id, list)
  }
  for (const shop of ctx.shops) {
    const store = shop.id
    if (!store.trim() || stores.get(store) !== 1) continue
    try { normalize(shop.periods, []) } catch { continue }
    const basis = new Set(shop.profitBasis)
    const blocked = new Set(shop.partial?.rows.map(r => r.sku.trim()))
    const rows = entries.get(store) ?? []
    for (const items of [shop.profitBasis ?? [], rows.map(e => e.row.item)]) {
      const seen = new Set<string>()
      for (const item of items) {
        const sku = item.sku.trim()
        if (seen.has(sku)) blocked.add(sku)
        seen.add(sku)
      }
    }
    for (const { row } of rows) {
      const { item } = row
      const { sku, pair } = item
      if (!row.ready || !basis.has(item) || item.direct || item.net !== false ||
          !sku.trim() || blocked.has(sku.trim()) || pair?.length !== 2) continue
      const scope = { group: 'Разбор', store, sku }
      const [x, y] = pair
      for (const key of ['delivery', 'ads'] as const) {
        if (![x[key], y[key]].every(v => Number.isSafeInteger(v) && v >= 0) || y[key] <= x[key]) continue
        const title = labels[key] + ' · рост расходов'
        if (!pair.every(p => Number.isSafeInteger(p.sales) && p.sales > 0 &&
          p.refunds === 0 && p.previous === 0 && p.current === 0)) {
          result.push({ ...scope, title, status: 'hold', amount: null,
            detail: 'Нет сопоставимых продаж без возвратов за оба периода.',
            action: 'Сверьте выручку до комиссии и отделите возвраты по SKU.' })
          continue
        }
        const a = BigInt(x.sales), b = BigInt(y.sales)
        const before = BigInt(x[key]), after = BigInt(y[key])
        // Compare unrounded shares at current sales, not the two expense totals.
        const gap = round(after * a - before * b, a)
        const amount = gap > 0n ? gap : 0n
        result.push({ ...scope, title, amount, status: amount > 0n ? 'check' : 'fact',
          detail: shop.periods.join(' → ') + '. Продажи: ' + rub(a) + ' → ' + rub(b) +
            '. Расходы: ' + rub(before) + ' → ' + rub(after) + '. Доля: ' + share(before, a) +
            ' → ' + share(after, b) + '. ' + (amount > 0n
              ? 'Сверх прежней доли при текущих продажах: ' + rub(amount) + '.'
              : 'Превышения в целых копейках нет.'),
          action: key === 'ads' ? 'Сверьте кампании и выкупы. Доля не доказывает эффект рекламы.'
            : 'Сверьте количество доставок и начисления. Доля не доказывает рост тарифа.' })
      }
    }
  }
  return result
}
