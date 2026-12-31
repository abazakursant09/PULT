import type { Shop82 } from './economy82'

// Keep key239 as the storage address. Compare this versioned value with the
// snapshot saved alongside the owner's inputs, not with the file revision.
export function fingerprint469(shop:Shop82):string {
  const period = shop.periods[1]
  const rows = (shop.native81 ?? []).filter(r => r.period === period).map(r => [
    r.sku, r.barcode, r.pack, r.qty, r.sales, r.net, r.commission, r.logistics,
    r.ads, r.storage, r.other, r.refunds, r.noReturn82 === true,
    r.returnCount83, r.returnFees83,
  ])
  // Canonical tuples preserve duplicate counts and distinguish zero from unknown.
  // Sorting only the new array leaves the XLSX evidence order intact.
  const sorted = rows.map(row => JSON.stringify(row)).sort()
  return JSON.stringify(['expenses469:v1', shop.costScope, shop.market, shop.id, period,
    Boolean(shop.partial), sorted])
}
