import { formatDriverMoney as money } from './money'
import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'

export function adloss(shop: PulseShop, rows: Row236[]): Finding[] {
  const basis = new Set(shop.profitBasis ?? [])
  const incomplete = new Set(shop.partial?.rows.map(row => row.sku))
  const seen = new Set<string>()
  const findings: Finding[] = []
  for (const { item, ready, cost, before, after } of rows) {
    if (!ready || !basis.has(item) || item.direct || incomplete.has(item.sku) ||
        !item.sku.trim() || typeof cost !== 'bigint' || cost < 0n ||
        typeof before !== 'bigint' || typeof after !== 'bigint' || after > before) continue
    const [previous, current] = item.pair
    const a = previous?.ads, b = current?.ads
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a < 0 || b <= a) continue

    const { sku } = item
    const id = JSON.stringify([shop.id, 'adloss', sku, item.unit])
    if (seen.has(id)) continue
    seen.add(id)
    findings.push({
      id, kind: 'adloss', sku, level: 'change', amount: b - a, tab: 1,
      title: `${sku}: расходы на рекламу выросли, вклад товара не вырос`,
      detail: `Реклама: ${money(BigInt(a))} → ${money(BigInt(b))} (${money(BigInt(b - a), true)}). ` +
        `Вклад товара: ${money(before)} → ${money(after)} (${money(after - before, true)}). ` +
        'Сверьте расходы по кампаниям с выкупами, ценами и возвратами. Эти изменения сами по себе не доказывают влияние рекламы.',
      ref: [shop.market, shop.label, sku, shop.periods.join(' → ')].join(' · '),
    })
  }
  return findings
}
