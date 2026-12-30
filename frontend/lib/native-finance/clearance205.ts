import {roundDriverDivision,skuUnitPrice} from './money'

export const inputs = ['Обычная цена, ₽','Цена распродажи, ₽','Себестоимость, ₽/шт.','Комиссия, %','Другие расходы, ₽/шт.','Хранение партии, ₽']
const b=BigInt, zero=b(0), one=b(1)
export function compareSale(count:number,fields:string[]){
  if(!Number.isSafeInteger(count)||count<=0||fields.length!==inputs.length)return null
  const amounts=fields.map(skuUnitPrice)
  if(amounts.some(x=>x===null))return null
  const [price,offer,cost,rate,variable,storage]=amounts as bigint[]
  if(!price||!offer||offer>price||rate>=b(10000))return null
  const profit=(p:bigint)=>(p-roundDriverDivision(p*rate,b(10000))-cost-variable)*b(count)
  const later=profit(price)-storage,now=profit(offer)
  const better=(p:bigint)=>profit(p)>=zero&&profit(p)>later
  let low=one,high=price
  while(low<high){
    const mid=(low+high)/b(2)
    if(better(mid))high=mid
    else low=mid+one
  }
  const floor=better(low)&&low<price?low:null
  return {floor,discount:floor===null?null:price-floor,now,later,delta:now-later,
    preferable:offer<price&&better(offer)}
}
