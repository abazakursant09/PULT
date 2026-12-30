import type { Insight } from './types250'

function priority(row: Insight): number {
  if (row.status === 'model') return row.amount !== null && row.amount > 0n ? 3 : 0
  if (row.status === 'check') return 2
  if (row.status === 'fact') return row.amount !== null && row.amount < 0n ? 2 : 0
  return row.status === 'hold' ? 1 : 0
}

function compare(a: Insight, b: Insight): number {
  const order = priority(b) - priority(a)
  if (order || a.status === 'hold') return order
  const magnitude = (n: bigint | null) => n === null ? -1n : n < 0n ? -n : n
  const left = magnitude(a.amount), right = magnitude(b.amount)
  return left === right ? 0 : left > right ? -1 : 1
}

export function queue62(rows: Insight[]): Insight[] {
  const best = new Map<string, Insight>()
  for (const row of rows) {
    if (!priority(row) || !row.action.trim() || /черновик|запрос не составлен/i.test(
      [row.group, row.title].join(' '))) continue
    const store = row.store?.trim(), sku = row.sku?.trim()
    // Без пары магазин + SKU нельзя сопоставить выгоду конкурирующих вариантов.
    if (row.status === 'model' && (!store || !sku)) continue
    const key = JSON.stringify(store && sku ? [store, sku] :
      [store || null, sku || null, row.title, row.detail, row.action])
    const prior = best.get(key)
    if (!prior || compare(row, prior) < 0) best.set(key, row)
  }
  return [...best.values()].sort(compare)
}
