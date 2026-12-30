import type {classify} from './assortment'

type Row=ReturnType<typeof classify>[number]
type Payment={id:string;day:number;amount:number}
type Offer={price:number;limit:number;days:number;fee:number}
export type Terms={
  rolling?:import('./rolling').Rolling
  production:number;shipping:number;intake:number;eta:number|null;aged:number;ageDays:number;daily:number
  offers:Partial<Record<'sale'|'move'|'return',Offer>>;payments?:Payment[]
}
const b=BigInt,z=b(0)
export function stamp(start:string,day:number){
  const d=new Date(start+'T00:00:00Z')
  d.setUTCDate(d.getUTCDate()+day)
  return d.toISOString().slice(0,10).split('-').reverse().join('.')
}
export function line(r:Row,qty:number){
  const d=r.data,t=d.calendar
  if(!t||(d.incoming&&!t.eta))return null
  const lead=t.production+t.shipping+t.intake
  const avg=d.series.reduce((a,x)=>a+x,0)/d.series.length
  const sd=Math.sqrt(d.series.reduce((a,x)=>a+(x-avg)**2,0)/d.series.length)
  const buffer=Math.ceil(sd*Math.sqrt(lead/7))
  const free=d.stock-d.reserved
  const demand=(day:number)=>Math.ceil(day*d.demand/7)
  const inbound=(day:number)=>day===t.eta?d.incoming:0
  let stock=free,trigger=0,empty=0,firstMiss=0
  const missing:number[]=[0]
  for(let i=1;i<=30;i++){
    stock+=inbound(i)
    const need=demand(i)-demand(i-1)
    if(!trigger&&stock-need<buffer&&d.demand>0)trigger=i
    const shortage=Math.max(0,need-stock)
    if(!firstMiss&&shortage)firstMiss=i
    stock=Math.max(0,stock-need)
    if(!empty&&!stock)empty=i
    missing.push(missing[i-1]+shortage)
  }
  const due=trigger?trigger-lead:0
  const order=qty?Math.max(1,due):null
  const arrival=order===null?null:order+lead
  let planned=free
  const lost:number[]=[0]
  for(let i=1;i<=30;i++){
    planned+=inbound(i)+(arrival===i?qty:0)
    const need=demand(i)-demand(i-1)
    lost.push(lost[i-1]+Math.max(0,need-planned))
    planned=Math.max(0,planned-need)
  }
  const spend=qty?b(qty)*r.cost+b(d.fixed):z
  const margin=r.margin>z?r.margin:z
  const surplus=Math.min(t.aged,Math.max(0,free-demand(30)-buffer))
  const hold=b(surplus)*b(t.daily)*b(30)
  const options=Object.entries(t.offers).map(([key,o])=>{
    const units=Math.min(surplus,o.limit)
    const cash=b(units)*(b(o.price)-b(t.daily)*b(o.days))-(units?b(o.fee):z)
    const gain=cash-b(units)*r.cost+b(units)*b(t.daily)*b(30)
    return {key,units,cash,gain,days:o.days}
  }).filter(o=>o.units>0).sort((a,c)=>a.gain>c.gain?-1:a.gain<c.gain?1:0)
  const best=options.find(o=>o.gain>z&&o.cash>z)
  return {r,t,qty,lead,buffer,due,trigger,firstMiss,empty,order,arrival,spend,margin,missing,lost,surplus,hold,options,best}
}
export function build(rows:Row[],plan:Map<string,number>,cash:bigint,reserve:bigint){
  const lines=rows.map(r=>line(r,plan.get(r.id)??0)).filter((l):l is NonNullable<typeof l>=>!!l)
  if(!rows.length||lines.length!==rows.length||new Set(rows.map(r=>r.data.asOf)).size!==1)return null
  const events=new Map<string,Payment>()
  let verified=true
  for(const l of lines){
    if(!l.t.payments)verified=false
    for(const e of l.t.payments??[]){
      const prev=events.get(e.id)
      if(prev&&(prev.day!==e.day||prev.amount!==e.amount))verified=false
      events.set(e.id,e)
    }
  }
  let balance=cash,firstGap=0,firstReserve=0,low=cash
  const calendar=[]
  for(let day=1;day<=30;day++){
    const buys=lines.reduce((n,l)=>n+(l.order===day?l.spend:z),z)
    let debit=z,credit=z
    for(const p of events.values())if(p.day===day){
      if(p.amount<0)debit-=b(p.amount)
      else credit+=b(p.amount)
    }
    balance-=buys+debit
    const trough=balance
    if(balance<low)low=balance
    if(!firstGap&&balance<z)firstGap=day
    if(!firstReserve&&balance<reserve)firstReserve=day
    balance+=credit
    calendar.push({day,buys,debit,credit,trough,balance})
  }
  const windows=[7,14,30].map(day=>{
    const risk=lines.reduce((n,l)=>n+b(l.missing[day])*l.margin,z)
    const left=lines.reduce((n,l)=>n+b(l.lost[day])*l.margin,z)
    const net=risk-left-lines.reduce((n,l)=>n+(l.order&&l.order<=day?b(l.r.data.fixed):z),z)
    const urgent=lines.filter(l=>l.lost[day]>0&&l.margin>z).sort((a,c)=>Number(c.margin*b(c.lost[day])-a.margin*b(a.lost[day])))
    return {day,risk,left,net,urgent:urgent[0]}
  })
  return {lines,windows,cash:verified?{calendar,firstGap,firstReserve,low}:null}
}
