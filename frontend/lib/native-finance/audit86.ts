import { days86 } from './days86'
import { net86 } from './net86'
import type { Cycle86, Result86, Shock86 } from './types86'

const count = (n:number) => Number.isSafeInteger(n) && n >= 0

export function audit86(lots:Cycle86[],start:bigint,horizon:number,shock:Shock86,result:Result86):boolean {
  if (typeof start !== 'bigint' || start < 0n || !count(horizon) ||
      !['roi','speed','gain'].includes(result.policy) || !Array.isArray(result.trades)) return false
  const catalog = new Map<string,Cycle86>()
  for (const lot of lots) {
    if (!lot.id.trim() || catalog.has(lot.id)) return false
    catalog.set(lot.id,lot)
  }
  const until = new Map<string,number>()
  const flows = new Map<number,bigint>()
  const add = (day:number,value:bigint) => flows.set(day,(flows.get(day) ?? 0n)+value)
  let spent = 0n, gain = 0n
  for (const t of [...result.trades].sort((a,b)=>a.order-b.order)) {
    const lot = catalog.get(t.id)
    const previous = until.get(t.id)
    if (!lot || typeof lot.cost !== 'bigint' || lot.cost <= 0n || !count(lot.max) ||
        !count(t.n) || !t.n || t.n > lot.max || !count(t.order) || !count(t.sale) || !count(t.paid) ||
        t.sale < t.order || t.paid < t.sale || t.paid <= t.order || t.paid > horizon ||
        (previous !== undefined && t.order < previous)) return false
    const dates = days86(lot,t.n,previous === undefined,shock)
    const net = net86(lot,shock)
    if (!dates || t.sale-t.order !== dates.sale || t.paid-t.order !== dates.paid ||
        net === null || t.spend !== lot.cost*BigInt(t.n) || t.gain !== net*BigInt(t.n)) return false
    until.set(t.id,t.paid)
    spent += t.spend
    gain += t.gain
    add(t.order,-t.spend)
    add(t.paid,t.spend+t.gain)
  }
  // Все поступления дня относятся к более ранним заказам и доступны до новых трат.
  let cash = start
  for (const day of [...flows.keys()].sort((a,b)=>a-b)) {
    cash += flows.get(day)!
    if (cash < 0n) return false
  }
  return spent === result.spent && gain === result.gain && cash === result.cash && cash === start+gain
}
