import type { Context, Entry } from './types250'

const historyFields = ['qty', 'sales', 'fee', 'delivery', 'ads', 'other', 'refunds'] as const
const fields = [...historyFields, 'previous', 'current'] as const
const clean = (s: string) => typeof s === 'string' && !!s && s === s.trim()
const key = (store: string, sku: string) => JSON.stringify([store, sku?.trim()])

// Index the authoritative shops first. Equal IDs do not authorize a replacement object.
export function guard60(ctx: Context) {
  const shops = new Map<string, Entry['shop'] | null>()
  const basis = new Map<string, Entry['row']['item'] | null>()
  const counts = new Map<string, number>()
  for (const shop of ctx.shops) {
    shops.set(shop.id, shops.has(shop.id) ? null : shop)
    for (const item of shop.profitBasis ?? []) {
      const id = key(shop.id, item.sku)
      basis.set(id, basis.has(id) ? null : item)
    }
    for (const part of shop.partial?.rows ?? []) basis.set(key(shop.id, part.sku), null)
  }
  for (const { shop, row } of ctx.entries) {
    const id = key(shop.id, row.item.sku)
    counts.set(id, (counts.get(id) ?? 0) + 1)
  }

  return ({ shop, row, points }: Entry, mode: 'ads' | 'price' | 'buy'): boolean => {
    const { item, cost, after } = row
    const id = key(shop.id, item.sku)
    if (shops.get(shop.id) !== shop || !clean(shop.id) || !clean(shop.market) ||
        !clean(item.sku) || !clean(item.unit) || counts.get(id) !== 1 ||
        shop.periods.length !== 2 || !shop.periods.every(clean) || shop.periods[0] >= shop.periods[1] ||
        row.ready !== true || item.net !== false || item.direct || item.pair?.length !== 2 ||
        typeof cost !== 'bigint' || cost < 0n || typeof after !== 'bigint' || !Array.isArray(points)) return false

    if (basis.get(id) !== item) return false
    const p = item.pair[1]
    if (!p || !fields.every(f => Number.isSafeInteger(p[f]) && p[f] >= 0) ||
        !p.qty || !p.sales || p.refunds || p.current || p.previous) return false
    const contribution = BigInt(p.sales) - BigInt(p.fee) - BigInt(p.delivery) -
      BigInt(p.ads) - BigInt(p.other) - BigInt(p.qty) * cost
    if (contribution !== after) return false
    if (!points.length) return mode !== 'buy'
    const last = points[points.length - 1]
    return last?.period === shop.periods[1] && last.cost === cost && last.contribution === after &&
      (!('previous' in last) || last.previous === 0) && (!('current' in last) || last.current === 0) &&
      historyFields.every(f => last[f] === p[f]) && points.every((point, i) =>
        !!point && (!i || points[i - 1].period < point.period))
  }
}
