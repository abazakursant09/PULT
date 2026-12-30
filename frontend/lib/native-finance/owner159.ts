import type { Shop82 } from './economy82'
import type { Product66 } from './margin66'
import { normalize } from './normalize237'

type Row = NonNullable<Shop82['native81']>[number]
type Scope = { store?: string; market?: string; revision?: string; costScope?: string; barcode?: string | null; pack?: number | null }
type Item = Product66 & Scope & { ads?: number; freight?: number; hasReturns?: boolean; previous67?: Item
  snapshot69?: Scope & { date: string; stock: number; refs: string[] } }
type Field = 'sales' | 'qty' | 'ads' | 'logistics' | 'commission' | 'refunds' | 'stock'
const valid = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0
const text = (s: string) => !!s?.trim() && s.trim() === s
const refs = (list?: string[]) => list?.filter(text) ?? []
const key = (r: { sku: string; period: string }) => JSON.stringify([r.sku, r.period])
function unique<T>(rows: T[], id: (r: T) => string) {
  const map = new Map<string, T | null>()
  for (const r of rows) map.set(id(r), map.has(id(r)) ? null : r)
  return map
}

export function owner159(s: Shop82): Shop82 {
  const out = { ...s }
  const source = s as Shop82 & { items66?: Item[]; insightPeriods?: unknown
    signals?: { turnover?: { status: string; refs?: string[]; balances?: (Scope & {
      sku: string; date: string; units: number; refs?: string[] })[] } } }
  if (!s.native81 || !text(s.id) || !text(s.revision) || !['ozon','wildberries','yandex'].includes(s.market) ||
      source.insightPeriods != null || s.periods.length !== 2) return out
  try { normalize(s.periods, []) } catch { return out }
  const native = unique(s.native81, key)
  const items = unique((source.items66 ?? []).flatMap(i =>
    i.period === s.periods[1] && i.previous67?.sku === i.sku && i.previous67.period === s.periods[0]
      ? [i, i.previous67] : [i]), key)
  const ledger = unique(s.profitBasis ?? [], p => p.sku)
  const turnover = source.signals?.turnover
  const balances = unique(turnover?.status === 'ok' ? turnover.balances ?? [] : [],
    b => JSON.stringify([b.sku, b.date]))
  const partial = new Set(s.partial?.rows.map(p => p.sku))
  out.native81 = s.native81.map((r): Row => {
    const row = { ...r, refs: [...r.refs], missing: [...r.missing] }
    const i = s.periods.indexOf(r.period)
    const matches = (x: Scope) => (x.store === undefined || x.store === s.id) &&
      (x.market === undefined || x.market === s.market) && (x.revision === undefined || x.revision === s.revision) &&
      (x.costScope === undefined || x.costScope === s.costScope) &&
      (x.pack === undefined || x.pack === r.pack) && (x.barcode === undefined || x.barcode === r.barcode)
    if (i < 0 || !text(r.sku) || !native.get(key(r)) || !refs(r.refs).length || !matches(r as Scope) ||
        (r.pack != null && (!valid(r.pack) || !r.pack)) || (r.barcode != null && !text(r.barcode))) return row
    const candidates = new Map<Field, number>()
    const evidence = new Set(r.refs)
    let conflict = false
    function offer(values: Partial<Record<Field, number | null>>, links: string[]) {
      for (const [field, value] of Object.entries(values) as [Field, number | null][]) {
        if (value == null) continue
        const known = r[field] ?? candidates.get(field)
        if (!valid(value) || (known != null && known !== value)) conflict = true
        else if (r[field] == null) {
          candidates.set(field, value)
          for (const link of links) evidence.add(link)
        }
      }
    }
    const item = items.get(key(r))
    if (item === null || (item && !matches(item))) return row
    const peer = native.get(key({ sku: r.sku, period: s.periods[1 - i] }))
    if (peer === null || (peer && (peer.pack !== r.pack || peer.barcode !== r.barcode))) return row
    if (item && refs(item.refs).length && item.complete === true && !item.missing.length &&
        Number.isSafeInteger(item.amount) && item.amount === r.net) {
      offer({ sales: item.sales, ads: item.ads, logistics: item.freight,
        qty: item.hasReturns || (r.refunds !== null && r.refunds > 0) ? null : item.qty }, refs(item.refs))
    }
    const snap = item?.snapshot69
    if (snap && matches(snap) && s.market !== 'wildberries' && snap.date === r.period.slice(-10) &&
        refs(snap.refs).length) offer({ stock: snap.stock }, refs(snap.refs))
    const balance = balances.get(JSON.stringify([r.sku, r.period.slice(-10)]))
    if (balance && matches(balance) && s.market !== 'wildberries' && i === 1) {
      const links = refs(balance.refs ?? turnover?.refs)
      if (links.length) offer({ stock: balance.units }, links)
    }

    const product = ledger.get(r.sku)
    const p = product?.pair[i]
    if (product && product.pair.length === 2 && !product.direct && product.net === false &&
        !partial.has(r.sku) && matches(product as Scope) && p && Number.isSafeInteger(r.net) &&
        Number.isSafeInteger(p.refunds) && [p.sales, p.qty, p.ads, p.delivery, p.fee, p.other, -p.refunds].every(valid) &&
        BigInt(p.sales) + BigInt(p.refunds) - BigInt(p.ads) - BigInt(p.delivery) -
          BigInt(p.fee) - BigInt(p.other) === BigInt(r.net!)) {
      offer({ sales: p.sales, qty: p.qty, commission: p.fee, ads: p.ads,
        logistics: p.delivery, refunds: -p.refunds }, r.refs)
    }
    if (conflict) return row
    for (const [field, value] of candidates) row[field] = value
    row.refs = [...evidence]
    return row
  })
  return out
}
