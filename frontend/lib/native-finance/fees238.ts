import { formatDriverMoney, roundDriverDivision } from './money'
import { normalize } from './normalize237'
import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'

function duplicates(names: string[]): Set<string> {
  const seen = new Set<string>()
  const repeated = new Set<string>()
  for (const name of names) {
    const sku = name.trim()
    if (seen.has(sku)) repeated.add(sku)
    seen.add(sku)
  }
  return repeated
}

export function fees(shop: PulseShop, rows: Row236[]): Finding[] {
  const basis = shop.profitBasis
  if (!basis?.length) return []
  try {
    normalize(shop.periods, [])
  } catch {
    return []
  }
  const expected = new Set(basis)
  const skip = duplicates(basis.map(item => item.sku))
  for (const sku of duplicates(rows.map(row => row.item.sku))) skip.add(sku)
  for (const row of shop.partial?.rows ?? []) skip.add(row.sku.trim())

  const findings: Finding[] = []
  for (const { item, ready } of rows) {
    const { sku, pair } = item
    if (ready !== true || !expected.has(item) || item.net !== false || item.direct ||
        !sku.trim() || skip.has(sku.trim()) || !item.unit.trim() || pair?.length !== 2) continue
    if (!pair.every(p => p && p.refunds === 0 && Number.isSafeInteger(p.sales) && p.sales > 0 &&
        Number.isSafeInteger(p.fee) && p.fee >= 0 && p.fee <= p.sales)) continue

    const [prior, current] = pair
    const base = BigInt(prior.sales)
    // Current sales × (current fee share − prior fee share), rounded only once.
    const delta = BigInt(current.fee) * base - BigInt(prior.fee) * BigInt(current.sales)
    const change = roundDriverDivision(delta, base)
    if (change <= 0n) continue
    findings.push({
      id: JSON.stringify([shop.id, 'fees', sku]), kind: 'fees', sku,
      level: 'change', amount: Number(change), tab: 1,
      title: sku + ' · Выросла доля комиссии в продажах',
      detail: 'При текущей сумме продаж комиссия на ' + formatDriverMoney(change) +
        ' выше, чем при прежней доле. Сверьте начисления по товару. Это не подтверждение переплаты.',
      ref: shop.label + ' · SKU ' + sku + ' · продажи и комиссия · ' + shop.periods.join(' → '),
    })
  }
  return findings
}
