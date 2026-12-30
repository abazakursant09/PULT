import type { Insight } from './types250'

// Optional structured evidence only. Never derive estimates from the wording.
type Evidence = Insight & { due?: string; risk?: boolean; probability?: number }

function rank(row: Insight) {
  if (row.status === 'fact') return row.amount !== null && row.amount < 0n ? 4 : 0
  if (row.status === 'check') return 3
  if (row.status === 'model') return row.amount !== null && row.amount > 0n ? 2 : 0
  return row.status === 'hold' ? 1 : 0
}

function deadline({ due }: Evidence) {
  if (typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due)) return null
  const time = Date.parse(due)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === due ? due : null
}

function chance({ probability }: Evidence) {
  return typeof probability === 'number' && probability >= 0 && probability <= 1 ? probability : null
}

function magnitude(value: bigint | null) {
  return value === null ? null : value < 0n ? -value : value
}

function compare(a: Evidence, b: Evidence) {
  const tier = rank(b) - rank(a)
  if (tier) return tier
  const x = deadline(a), y = deadline(b)
  if (x !== y) return x === null || (y !== null && x > y) ? 1 : -1
  if ((a.risk === true) !== (b.risk === true)) {
    // Risk calls for earlier review, but is not a reason to prefer a risky model.
    return (a.risk === true) === (a.status === 'model') ? 1 : -1
  }
  if (a.status === 'hold') return 0
  const left = magnitude(a.amount), right = magnitude(b.amount)
  if (left !== right) return left === null || (right !== null && left < right) ? 1 : -1
  if (a.status === 'model') {
    const p = chance(a), q = chance(b)
    if (p !== q) return p === null || (q !== null && p < q) ? 1 : -1
  }
  return 0
}

export function priority63(rows: Insight[]): Insight[] {
  const best = new Map<string, Insight>()
  for (const row of rows) {
    if (!rank(row) || !row.action.trim() || /черновик|запрос не составлен/i.test(
      [row.group, row.title].join(' '))) continue
    const store = row.store?.trim(), sku = row.sku?.trim()
    if (row.status === 'model' && (!store || !sku)) continue
    const key = JSON.stringify(store && sku ? [store, sku] :
      [store || null, sku || null, row.title, row.detail, row.action])
    const prior = best.get(key)
    if (!prior || compare(row, prior) < 0) best.set(key, row)
  }
  return [...best.values()].sort(compare)
}
