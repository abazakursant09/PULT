import type { Cycle86, Shock86 } from './types86'

export const base86:Shock86 = {drop:10,delay:0,freight:0,returns:0}
export const stress86:Shock86 = {drop:25,delay:7,freight:20,returns:5}

function ceilPercent(amount:bigint, percent:number):bigint {
  return (amount*BigInt(percent)+99n)/100n
}

export function net86(lot:Cycle86, shock:Shock86):bigint|null {
  const {freight,returns} = shock
  if (![freight,returns].every(p => Number.isSafeInteger(p) && p >= 0)) return null
  let extraFreight = 0n
  if (freight > 0) {
    if (lot.shipping == null || lot.shipping < 0n) return null
    extraFreight = ceilPercent(lot.shipping,freight)
  }
  // Резерв сценария, а не фактические возвраты. База — до удорожания логистики.
  const reserve = ceilPercent(lot.cost+lot.gain,returns)
  return lot.gain-extraFreight-reserve
}
