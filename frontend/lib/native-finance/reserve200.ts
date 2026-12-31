import {skuUnitPrice} from './money'

// The order budget is already net of mandatory payments. No other plan is charged.
export function orderBudget(budget:string,reserve:string){
  const total=skuUnitPrice(budget)
  const protectedAmount=reserve.trim()?skuUnitPrice(reserve):BigInt(0)
  if(total===null||protectedAmount===null)return null
  return {
    available:total>protectedAmount?total-protectedAmount:BigInt(0),
    missingReserve:protectedAmount>total?protectedAmount-total:BigInt(0),
  }
}
