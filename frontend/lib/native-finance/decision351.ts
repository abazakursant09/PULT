import type { Insight } from './types250'

// Only a negative amount on the check itself affects monetary priority.
// A fact or model for the same SKU cannot supply a missing amount.
function compare(a: Insight, b: Insight): number {
  const x = a.amount !== null && a.amount < 0n ? a.amount : null
  const y = b.amount !== null && b.amount < 0n ? b.amount : null
  if (x !== y) return x === null || (y !== null && x > y) ? 1 : -1
  for (const field of ['store', 'sku', 'title', 'group', 'action', 'detail'] as const) {
    const left = a[field] ?? ''
    const right = b[field] ?? ''
    if (left !== right) return left < right ? -1 : 1
  }
  if (a.amount === b.amount) return 0
  if (a.amount === null) return 1
  if (b.amount === null) return -1
  return a.amount < b.amount ? -1 : 1
}

export function priority351(lines: Insight[]): Insight[] {
  const selected: Insight[] = []
  const seen = new Set<string>()
  for (const line of lines.filter(item => item.status === 'check').sort(compare)) {
    const store = line.store?.trim() || ''
    const sku = line.sku?.trim() || ''
    // A store-wide check has its own scope. Unscoped checks have no SKU identity.
    const key = JSON.stringify([store, sku, store || sku ? '' : line.title.trim()])
    if (seen.has(key)) continue
    seen.add(key)
    selected.push(line)
    if (selected.length === 3) break
  }
  return selected
}
