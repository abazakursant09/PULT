import type {Item68, Pick68} from './input68'

type Row = Item68 & {cap:number}
type State = {spend:bigint;gain:bigint;prev?:State;pick?:Pick68}

export function opt68(rows:Row[], budget:bigint):Pick68[]|null {
  if (budget < 0n) return null
  const seen = new Map<string,Row>()
  const items = []
  let full = 0n
  for (const row of rows) {
    const {store,sku,period,net,qty,cost,cap} = row
    const key = JSON.stringify([store,sku])
    const prior = seen.get(key)
    if (prior) {
      if (prior.period !== period || prior.net !== net || prior.qty !== qty ||
          prior.cost !== cost || prior.cap !== cap) return null
      continue
    }
    seen.set(key,row)
    if (!store || !sku || net === null || net <= 0n || cost === null || cost < 0n ||
        qty === null || !Number.isSafeInteger(qty) || qty <= 0 ||
        !Number.isSafeInteger(cap) || cap <= 0) continue
    const q = BigInt(qty)
    const limit = cost * BigInt(cap) <= budget ? BigInt(cap) : budget / cost
    const gain = net * limit / q
    if (!gain) continue
    // Последние единицы могут не прибавить ни копейки из-за округления.
    const units = (gain * q + net - 1n) / net
    const best = {store,sku,units:Number(units),spend:cost*units,gain}
    full += best.spend
    items.push({best,net,q,cost})
  }
  if (full <= budget) return items.map(item => item.best)

  let frontier:State[] = [{spend:0n,gain:0n}]
  let work = 500_000
  for (const {best,net,q,cost} of items) {
    const next = new Map<bigint,State>()
    for (const prev of frontier) {
      const left = budget - prev.spend
      const max = best.spend <= left ? best.units : Number(left / cost)
      work -= max + 1
      if (work < 0) return null
      for (let units = 0; units <= max; units++) {
        const n = BigInt(units)
        const spend = prev.spend + cost*n
        const gain = prev.gain + net*n/q
        const old = next.get(spend)
        if (old && old.gain >= gain) continue
        const pick = {store:best.store,sku:best.sku,units,spend:spend-prev.spend,gain:gain-prev.gain}
        next.set(spend,units ? {spend,gain,prev,pick} : prev)
      }
    }
    // При меньшем расходе и не меньшем вкладе доступны все те же продолжения.
    frontier = []
    for (const spend of [...next.keys()].sort((a,b) => a < b ? -1 : a > b ? 1 : 0)) {
      const state = next.get(spend)!
      if (!frontier.length || state.gain > frontier[frontier.length-1].gain) frontier.push(state)
    }
  }
  const picks:Pick68[] = []
  let state = frontier[frontier.length-1]
  while (state.prev && state.pick) {
    picks.push(state.pick)
    state = state.prev
  }
  return picks.reverse()
}
