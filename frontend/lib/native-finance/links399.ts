import { eligible67 } from './buy67'
import { focus69 } from './focus69'
import { priority63 } from './priority63'
import { risk } from './risk207'
import type { Item68 } from './input68'
import type { Insight } from './types250'

export function purchaseCap399(row:Item68):number|null {
  return eligible67(row) ? risk(row.stock,row.qty,row.incoming) : null
}

// Та же очередь, что в decisions62. Блокировка относится ко всей паре магазин/SKU.
export function focusPlan399(plan:Insight[]):Insight[] {
  const key = (r:Insight) => JSON.stringify([r.store?.trim(),r.sku?.trim()])
  const scoped = plan.filter(r=>r.store?.trim() && r.sku?.trim())
  const blocked = new Map<string,Insight>()
  for (const r of scoped) if (r.status==='hold' && !blocked.has(key(r))) blocked.set(key(r),r)
  const active = scoped.filter(r=>!blocked.has(key(r)))
  const ranked = priority63(active)
  const first = new Set(focus69([{name:'План по товарам',rows:ranked}]).map(key))
  const selected = new Map<string,Insight>()
  // Нулевые и положительные факты не входят в priority63, но нужны в полном плане.
  for (const r of [...ranked.filter(r=>first.has(key(r))),...ranked,...active,...blocked.values()]) {
    if (!selected.has(key(r))) selected.set(key(r),r)
  }
  return [...selected.values(),...plan.filter(r=>!r.store?.trim() || !r.sku?.trim())]
}
