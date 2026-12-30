import {formatDriverMoney,roundDriverDivision} from './money'
import {skuMoneyCents,skuUnitPrice} from './money'
import type {SourceConflict} from './reconciliation-status'

export type AdReviewRow={
  label:string;spent:string;previous?:string;refs:string[];action:string;note?:string;sku?:string
  retained?:number;attribution?:string;cutoff?:string;previousRetained?:number;previousCutoff?:string
  paidBefore?:number;paidAfter?:number;paidUnit?:string
}
export type AdReview={period:string|null;note:string;emptyAction:string;rows:AdReviewRow[];conflict?:SourceConflict;historical?:AdReview}
const zero=BigInt(0),one=BigInt(1)
function count(n:number|undefined){
  return typeof n==='number'&&Number.isSafeInteger(n)&&n>=0 ? BigInt(n):null
}
function cutoff(raw:string|undefined){
  if(!raw||!/^\d{4}-\d{2}-\d{2}$/.test(raw))return false
  const date=new Date(raw+'T00:00:00Z')
  return !Number.isNaN(date.valueOf())&&date.toISOString().slice(0,10)===raw
}
export function adReviewView(input?:AdReview){
  if(!input)return null
  const keys=new Map<string,number>()
  for(const row of input.rows){
    const key=row.label+'\0'+(row.sku??'')
    keys.set(key,(keys.get(key)??0)+1)
  }
  const rows=input.rows.flatMap(row=>{
    const key=row.label+'\0'+(row.sku??'')
    const spent=skuMoneyCents(row.spent), before=skuMoneyCents(row.previous)
    if(!row.label||keys.get(key)!==1||!row.refs?.some(ref=>ref.trim())||spent===null)return []
    const retained=input.period&&row.sku&&row.attribution?.trim()&&cutoff(row.cutoff)?count(row.retained):null
    const priorRetained=retained!==null&&before!==null&&cutoff(row.previousCutoff)?count(row.previousRetained):null
    const a=count(row.paidBefore),b=count(row.paidAfter),delta=before===null?null:spent-before
    const volume=before!==null&&before>=zero&&spent>=zero&&a!==null&&a>zero&&b!==null&&b>zero&&row.paidUnit?.trim()
      ?roundDriverDivision((b-a)*before,a):null
    return [{...row,key,spentCents:spent,retainedCount:retained,delta,
      deltaText:delta===null?null:formatDriverMoney(delta,true),
      costPerRetained:retained!==null&&retained>zero&&spent>=zero?formatDriverMoney(roundDriverDivision(spent,retained)):null,
      previousCostPerRetained:priorRetained!==null&&priorRetained>zero&&before!==null&&before>=zero
        ?formatDriverMoney(roundDriverDivision(before,priorRetained)):null,
      paidEffect:volume!==null&&delta!==null?{volume:formatDriverMoney(volume,true),
        average:formatDriverMoney(delta-volume,true)}:null}]
  })
  rows.sort((a,b)=>{
    const changeA=a.delta??zero,changeB=b.delta??zero
    if(changeA!==changeB)return changeA>changeB?-1:1
    if(a.spentCents!==b.spentCents)return a.spentCents>b.spentCents?-1:1
    return a.key.localeCompare(b.key)
  })
  const first=rows.find(row=>row.delta!==null&&row.delta>zero)??rows.find(row=>row.spentCents>zero)
  return {...input,rows,first}
}

// All seller input is kept in the client. Never call this in a report export.
export function privateAdOutcome(spent:bigint,retained:bigint|null,unitResult:string,unitCost:string,attested:boolean){
  const raw=unitResult.trim()
  const negative=raw.startsWith('-')||raw.startsWith('−')
  const magnitude=skuUnitPrice(negative?raw.slice(1):raw)
  const cost=skuUnitPrice(unitCost)
  if(!attested||retained===null||retained<zero||spent<zero||magnitude===null||cost===null)return null
  const margin=(negative?-magnitude:magnitude)-cost
  return {result:formatDriverMoney(retained*margin-spent),
    needed:margin>zero?String((spent+margin-one)/margin):null}
}
