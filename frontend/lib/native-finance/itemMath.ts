import {skuUnitPrice as parse,formatDriverMoney as rub} from './money'
export type ItemFact={sku:string;amount:number;delivery:number;qty:number|null;fees:Record<string,number>;period:string;limited:boolean}
export type Audit={items:ItemFact[];notes:string[];owner?:{period:string;shared:string;covered:boolean;gaps:string[]}}
export type Input={price?:string;pack?:string;qty?:string;unit?:string}
export type SavedInput=Input&{sku:string;period:string;revision:string}
type Identity=Pick<ItemFact,'sku'|'period'>
export function editKey(scope:string|undefined,id:string,revision:string|undefined,row:Identity){
 return JSON.stringify([scope,id,revision,row.sku,row.period])
}
export function savedInput(history:readonly SavedInput[],row:Identity,revision:string|undefined):Input{
 if(!row.sku?.trim()||!row.period?.trim())return {}
 for(let i=history.length-1;i>=0;i--){
   const entry=history[i]
   if(entry.sku!==row.sku||entry.period!==row.period)continue
   const {price,pack,unit}=entry
   const result:Input={price,pack,unit}
   if(revision?.trim()&&entry.revision===revision&&entry.qty!=null)result.qty=entry.qty
   return result
 }
 return {}
}
export function cost(price:string,pack:string){
 const unit=parse(price)
 return unit!==null&&/^[1-9]\d{0,4}$/.test(pack)?unit*BigInt(pack):null
}
export function calc(r:ItemFact,i:Input){
 const price=cost(i.price??'',i.pack??'1')
 const count=r.qty??(/^[1-9]\d{0,6}$/.test(i.qty??'')?Number(i.qty):null)
 const fees=Object.values(r.fees).reduce((a,v)=>a+BigInt(v),BigInt(0))
 const remaining=BigInt(r.amount)-BigInt(r.delivery)-fees
 return {remaining,contribution:price===null||!count?null:remaining-price*BigInt(count)}
}
export function explain(r:ItemFact,i:Input){
 const {remaining,contribution}=calc(r,i)
 const parts=Object.entries(r.fees).map(([k,v])=>k+' '+rub(-BigInt(v),true))
 return [r.sku+' · '+r.period,...parts,'После связанных расходов '+rub(remaining),
   contribution===null?'Нужны цена, состав упаковки и количество': 'После себестоимости '+rub(contribution)+(r.qty===null?' · количество продавца':''),
   r.limited?'Часть операций не распределена':'До остальных затрат и налогов'].join(' · ')
}
