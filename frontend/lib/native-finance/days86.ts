import type {Cycle86, Shock86} from './types86'

export function days86(lot:Cycle86, n:number, first:boolean, shock:Shock86):{sale:number;paid:number}|null {
  const {max,stock,demand,days,lead,lag} = lot
  const {drop,delay} = shock
  if (typeof first !== 'boolean' ||
      ![n,max,stock,demand,days,lead,lag,drop,delay].every(v=>Number.isSafeInteger(v) && v >= 0) ||
      n === 0 || n > max || demand === 0 || days === 0 || drop >= 100) return null

  const units = BigInt(n) + (first ? BigInt(stock) : 0n)
  const numerator = units * BigInt(days) * 100n
  const denominator = BigInt(demand) * BigInt(100-drop)
  const sale = BigInt(lead) + (numerator + denominator - 1n) / denominator
  const paid = sale + BigInt(lag) + BigInt(delay)
  if (paid > BigInt(Number.MAX_SAFE_INTEGER)) return null
  return {sale:Number(sale),paid:Number(paid)}
}
