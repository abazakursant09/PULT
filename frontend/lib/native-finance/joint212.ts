import {split} from './split207'

type Buy = {id:string, cost:number, gain:number, limit:number}
type Rescue = {id:string, target:string, donor?:string, fee:number, net:number}
type Plan = {orders:Record<string,number>, spent:number, gain:number, chosen:string[]}

const validId = (id:string) => typeof id === 'string' && !!id && id.trim() === id
const MAX_OPTIONS = 128, MAX_VISITS = 50000, MAX_SPLITS = 128

export function joint(budget:number, buys:Buy[], options:Rescue[]):Plan|null {
  if (!Number.isSafeInteger(budget) || budget < 0 || !Array.isArray(buys) ||
      !Array.isArray(options) || options.length > MAX_OPTIONS) return null
  const ids = new Set<string>()
  const groups = new Map<string, Rescue[]>()
  for (const o of options) {
    if (!o || !validId(o.id) || ids.has(o.id) || !validId(o.target) ||
        (o.donor !== undefined && (!validId(o.donor) || o.donor === o.target)) ||
        !Number.isSafeInteger(o.fee) || o.fee < 0 || !Number.isSafeInteger(o.net)) return null
    ids.add(o.id)
    if (o.net <= 0 || o.fee > budget) continue
    const list = groups.get(o.target) ?? []
    list.push(o)
    groups.set(o.target, list)
  }

  const targets = [...groups.keys()].sort().map(key =>
    groups.get(key)!.sort((a,b) => a.id < b.id ? -1 : 1))
  const donors = new Set<string>()
  const chosen:string[] = []
  const byFee = new Map<number, {net:number, ids:string[]}>()
  let visits = 0

  // Only completed rescue sets can be compared without their donor constraints.
  function visit(index:number, fee:number, net:number):boolean {
    if (++visits > MAX_VISITS || !Number.isSafeInteger(net)) return false
    if (index === targets.length) {
      const prior = byFee.get(fee)
      if (!prior || net > prior.net) byFee.set(fee, {net, ids:[...chosen]})
      return true
    }
    if (!visit(index+1, fee, net)) return false
    for (const o of targets[index]) {
      if (o.fee > budget-fee || (o.donor && donors.has(o.donor))) continue
      if (o.donor) donors.add(o.donor)
      chosen.push(o.id)
      if (!visit(index+1, fee+o.fee, net+o.net)) return false
      chosen.pop()
      if (o.donor) donors.delete(o.donor)
    }
    return true
  }
  if (!visit(0,0,0)) return null

  let best:Plan|null = null
  let highest = -1, calls = 0
  for (const fee of [...byFee.keys()].sort((a,b) => a-b)) {
    const rescue = byFee.get(fee)!
    if (rescue.net <= highest) continue
    highest = rescue.net
    if (++calls > MAX_SPLITS) return null
    const buy = split(budget-fee, buys)
    if (!buy) return null
    const spent = fee + buy.spent, gain = rescue.net + buy.gain
    if (!Number.isSafeInteger(gain)) return null
    if (!best || gain > best.gain || (gain === best.gain && spent < best.spent)) {
      best = {orders:buy.orders, spent, gain, chosen:rescue.ids.sort()}
    }
  }
  return best
}
