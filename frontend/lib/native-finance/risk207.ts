/** Additional units needed after free stock and confirmed incoming units. */
export function risk(stock: number | null, needed: number | null, incoming: number | null): number | null {
  if (stock === null || needed === null || incoming === null) return null
  if (![stock, needed, incoming].every(n => Number.isSafeInteger(n) && n >= 0)) return null
  return Math.max(0, needed - stock - incoming)
}
