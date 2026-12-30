type Row = {id:string; cost:number; gain:number; limit:number}
type Plan = {orders:Record<string,number>; spent:number; gain:number}
type State = {spent:number; gain:number; pick?:{id:string; qty:number; prev:State}}

const MAX_ROWS = 1000
const MAX_FRONTIER = 25000
const MAX_VISITS = 500000

// Each binary block is optional once. Keep only strictly increasing gains
// in cost order: any cheaper equivalent can take the same remaining blocks.
export function split(budget:number, rows:Row[]):Plan|null {
  if (!Number.isSafeInteger(budget) || budget < 0 || !Array.isArray(rows) || rows.length > MAX_ROWS) return null
  const ids = new Set<string>()
  for (const r of rows) {
    if (!r || typeof r.id !== 'string' || !r.id.trim() || r.id !== r.id.trim() || ids.has(r.id) ||
        !Number.isSafeInteger(r.cost) || r.cost <= 0 || !Number.isSafeInteger(r.gain) ||
        !Number.isSafeInteger(r.limit) || r.limit < 0) return null
    ids.add(r.id)
  }
  let frontier:State[] = [{spent:0, gain:0}]
  let visits = 0
  for (const r of [...rows].sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) {
    if (r.gain <= 0) continue
    let remaining = Math.min(r.limit, Math.floor(budget / r.cost))
    for (let block = 1; remaining > 0; block *= 2) {
      visits += frontier.length
      if (visits > MAX_VISITS) return null
      const qty = Math.min(block, remaining)
      remaining -= qty
      const cost = qty * r.cost
      const gain = qty * r.gain
      if (!Number.isSafeInteger(cost) || !Number.isSafeInteger(gain)) return null
      const candidates = frontier.slice()
      for (const prev of frontier) {
        if (prev.spent > budget - cost) break
        const total = prev.gain + gain
        if (!Number.isSafeInteger(total)) return null
        candidates.push({spent:prev.spent + cost, gain:total, pick:{id:r.id, qty, prev}})
      }
      candidates.sort((a,b) => a.spent - b.spent || b.gain - a.gain)
      frontier = []
      for (const state of candidates) {
        if (frontier.length && frontier[frontier.length - 1].gain >= state.gain) continue
        if (frontier.length >= MAX_FRONTIER) return null
        frontier.push(state)
      }
    }
  }
  const best = frontier[frontier.length - 1]
  const orders:Record<string,number> = Object.create(null)
  for (let pick = best.pick; pick; pick = pick.prev.pick) {
    orders[pick.id] = (orders[pick.id] ?? 0) + pick.qty
  }
  return {orders, spent:best.spent, gain:best.gain}
}
