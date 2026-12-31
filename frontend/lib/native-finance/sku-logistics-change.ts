import {formatDriverMoney,roundDriverDivision,skuMoneyCents} from './money'
import type {NativeFinancePreview} from './types'

const DAY=86_400_000
const whole=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s
const month=(s:string)=>{const d=new Date(s);d.setUTCMonth(d.getUTCMonth()+1);return d.getTime()}
type Direction='forward'|'reverse'
const kinds=['forward','reverse'] as const
type Point={sku:string;direction:Direction;count:number;amount:bigint;refs:string[]}
export type SkuLogisticsWindow={start:string;end:string;market:string;points:Point[]}
export type SkuLogisticsChange={period:string;lines:{
  sku:string;direction:Direction;before:string;after:string;delta:string;volume:string;unitCost:string;
  countBefore:number;countAfter:number;averageBefore:string;averageAfter:string;refs:string[]
}[]; note:string}
const note='Сравниваем соседние закрытые периоды по одному SKU и виду доставки. Сначала меняем число операций при прежнем среднем расходе; копейку округления относим к стоимости операции. Это средний расход, не тариф.'
const count=(n:number|undefined):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0

export function captureSkuLogistics(result:NativeFinancePreview,market:string):SkuLogisticsWindow|null {
  const view=result.skuLogistics, ranges=result.intake?.periods
  if(!view?.period||!ranges?.length||view.unmatched!==0||result.documentReview?.documents.some(d=>d.status==='hold')) return null
  const parse=(range:string)=>{
    const [a,b,...rest]=range.split('/')
    return !rest.length&&whole(a??'')&&whole(b??'')&&a<=b?[a,b] as const:null
  }
  const bounds=ranges.map(parse)
  if(bounds.some(b=>!b)) return null
  const [start,end]=bounds[bounds.length-1]!
  const fullMonth=start.endsWith('-01')&&Date.parse(end)+DAY===month(start)
  const combinedWb=ranges.length===2&&market==='wildberries'
  const left=combinedWb?bounds[0]![0]:start
  if(combinedWb&&Date.parse(start)-Date.parse(bounds[0]![1])!==DAY) return null
  if(view.period!==left+'/'+end&&!(market!=='wildberries'&&fullMonth&&view.period===start.slice(0,7))) return null
  const seen=new Set<string>()
  const points:Point[]=[]
  for(const row of view.rows){
    if(!row.sku.trim()||seen.has(row.sku)) return null
    seen.add(row.sku)
    if(row.status==='partial') continue
    const [before,after,forward,reverse,drag]=[row.before,row.after,row.forward,row.reverse,row.drag].map(skuMoneyCents)
    const refs=Array.from(new Set(row.refs.filter(r=>r.trim()))).sort()
    if(before===null||after===null||forward===null||reverse===null||drag===null||!refs.length||
      forward<BigInt(0)||reverse<BigInt(0)||forward+reverse!==drag||before-drag!==after) continue
    const amounts={forward,reverse}
    for(const direction of kinds){
      const n=row.operations?.[direction]
      if(count(n)&&n>0) points.push({sku:row.sku,direction,count:n,amount:amounts[direction],refs})
    }
  }
  return points.length?{start:left,end,market,points}:null
}

export function compareSkuLogistics(a:SkuLogisticsWindow,b:SkuLogisticsWindow|null):SkuLogisticsChange|undefined {
  if(!b||a.market!==b.market) return undefined
  if(a.start===b.start&&a.end===b.end) return undefined // replacement is not a new period
  const sameLength=Date.parse(a.end)-Date.parse(a.start)===Date.parse(b.end)-Date.parse(b.start)
  const full=(x:SkuLogisticsWindow)=>x.start.endsWith('-01')&&Date.parse(x.end)+DAY===month(x.start)
  if(Date.parse(b.start)-Date.parse(a.end)!==DAY||!(sameLength||full(a)&&full(b))) return undefined
  const lines=b.points.flatMap(cur=>{
    const prior=a.points.find(p=>p.sku===cur.sku&&p.direction===cur.direction)
    if(!prior) return []
    const p=BigInt(prior.count),q=BigInt(cur.count),delta=cur.amount-prior.amount
    const volume=roundDriverDivision(prior.amount*(q-p),p)
    return [{sku:cur.sku,direction:cur.direction,before:formatDriverMoney(prior.amount),after:formatDriverMoney(cur.amount),
      delta:formatDriverMoney(delta,true),volume:formatDriverMoney(volume,true),unitCost:formatDriverMoney(delta-volume,true),
      countBefore:prior.count,countAfter:cur.count,averageBefore:formatDriverMoney(roundDriverDivision(prior.amount,p)),
      averageAfter:formatDriverMoney(roundDriverDivision(cur.amount,q)),refs:Array.from(new Set([...prior.refs,...cur.refs]))}]
  })
  return lines.length?{period:`${a.start}/${a.end} → ${b.start}/${b.end}`,lines,note}:undefined
}
