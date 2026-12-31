type Option = {id:string, cost:number, gain:number, limit:number}

export function alternative(budget:number, rows:Option[]): {id:string, gain:number} | null {
  const valid = (n:number) => Number.isSafeInteger(n) && n >= 0
  if (!valid(budget)) return null
  const seen = new Map<string, Option>()
  let best: {id:string, gain:number} | null = null
  for (const row of rows) {
    const {id, cost, gain, limit} = row
    if (typeof id !== 'string' || !id.trim() || id !== id.trim() ||
        !valid(cost) || !valid(gain) || !valid(limit)) return null
    const prior = seen.get(id)
    if (prior) {
      if (prior.cost !== cost || prior.gain !== gain || prior.limit !== limit) return null
      continue
    }
    seen.set(id, row)
    const units = cost === 0 ? limit : Math.min(limit, Number(BigInt(budget) / BigInt(cost)))
    const total = units * gain
    if (!Number.isSafeInteger(total)) return null
    if (total > 0 && (!best || total > best.gain || (total === best.gain && id < best.id))) {
      best = {id, gain:total}
    }
  }
  return best
}
