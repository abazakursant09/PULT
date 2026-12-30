import type {ProfitSku,ProfitPeriod} from './types'
import {roundDriverDivision as round} from './money'

const b=BigInt,z=b(0),one=b(1)
export type Result={item:ProfitSku;ready:boolean;before:bigint;after:bigint;factors:Record<string,bigint>}
export type Option={kind:'delivery'|'ads'|'price';title:string;target:bigint;gain:bigint}
const ceil=(n:bigint,d:bigint)=>n>z?(n+d-one)/d:z
const retained=(p:ProfitPeriod)=>b(p.sales)+b(p.refunds)-b(p.fee)
function comparable(x:ProfitPeriod,y:ProfitPeriod){
  return x.qty>0&&y.qty>0&&!x.previous&&!y.previous&&!x.current&&!y.current&&
    !x.refunds&&!y.refunds&&x.sales>0&&y.sales>0
}
export function review(row:Result){
  if(!row.ready)return null
  const {item,after,before}=row,[x,y]=item.pair
  const q=b(y.qty),income=retained(y)
  // Reprice only the retained units; a cross-period refund has no unique new price.
  const sold=q-b(y.current)
  const base=b(y.sales)+b(y.refunds)
  const price=!y.previous&&sold>z&&income>z&&y.fee>=0&&y.refunds<=0&&
    (y.current>0)===(y.refunds<0)&&(!y.current||base*q===b(y.sales)*sold)
    ?ceil((income-after)*base,income*sold):null
  const cap=y.ads>=0?after+b(y.ads):null
  const options:Option[]=[]
  if(comparable(x,y)){
    for(const kind of ['delivery','ads'] as const){
      if(x[kind]<=0||y[kind]<=0)continue
      const target=round(b(x[kind])*q,b(x.qty))
      const gain=b(y[kind])-target
      if(gain>z)options.push({kind,target,gain,title:kind==='ads'?'Сверить расходы на рекламу с выкупами':'Проверить тариф и маршрут доставки'})
    }
    if(price!==null&&after<z&&!item.direct&&x.fee>=0&&b(x.sales)*q>b(y.sales)*b(x.qty)){
      const target=b(x.sales)/b(x.qty)
      const gain=target*q-round(target*q*b(y.fee),b(y.sales))-income
      // A smaller loss is not a viable price. Check the unit floor as well:
      // rounding the total commission can mask a shortfall of less than a cent.
      if(target>=price&&gain>z&&after+gain>=z)
        options.push({kind:'price',title:'Проверить возврат к прежней средней цене',target,gain})
    }
  }
  options.sort((a,c)=>a.gain>c.gain?-1:a.gain<c.gain?1:0)
  const driver=Object.entries(row.factors).filter(([,n])=>n<z).sort((a,c)=>a[1]<c[1]?-1:a[1]>c[1]?1:0)[0]
  const stop=after<z&&before<z&&!item.direct&&comparable(x,y)
  return {price,cap,options,best:options[0] as Option|undefined,driver,stop}
}
export function queue(rows:Result[]){
  const entries=rows.flatMap(row=>{
    const report=review(row)
    if(!report||(!report.best&&row.after>=z&&row.after>=row.before))return []
    return [{row,report,gain:report.best?.gain??z}]
  }).sort((a,c)=>a.gain!==c.gain?(a.gain>c.gain?-1:1):a.row.after<c.row.after?-1:1)
  return {entries,gain:entries.reduce((s,r)=>s+r.gain,z)}
}
export function audit(kind:Option['kind'],item:ProfitSku){
  const [x,y]=item.pair
  if(!comparable(x,y)||x.qty!==y.qty)return null
  if(kind==='price')return retained(y)-retained(x)
  if(x[kind]<=0||y[kind]<=0)return null
  return b(x[kind])-b(y[kind])
}
