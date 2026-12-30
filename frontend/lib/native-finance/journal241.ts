import {key240,load240} from './guard240'
import {follow} from './follow240'
import type {PulseShop,ProfitPeriod} from './types'
import type {Row236} from './types236'
import type {Saved} from './types240'
import type {Point,Outcome,Entry} from './types250'
import {formatDriverMoney as rub} from './money'
import {normalize} from './normalize237'
import {price} from './price239'
import {freight} from './freight239'
import {budget} from './budget239'
import {guard,save240} from './guard240'

type Sample={period:string;data:ProfitPeriod;contribution:string;cost:string|null}
type Book={samples:Sample[];plans:Saved[];proposals?:Saved[]}
export type Disk=Pick<Storage,'getItem'|'setItem'>
export function bookKey(shop:PulseShop,row:Row236){
  const key=key240(shop,row)
  return key?'history241:'+key:null
}
function read(disk:Disk,shop:PulseShop,row:Row236):Book{
  const key=bookKey(shop,row)
  const raw=key&&disk.getItem(key)
  if(!raw)return {samples:[],plans:[]}
  const b:Book=JSON.parse(raw)
  if(!Array.isArray(b.samples)||!Array.isArray(b.plans))throw Error('История повреждена.')
  for(const p of b.samples){
    if(!/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(p.period)||!p.data||
      !['qty','sales','ads','delivery','fee','other','previous','current','refunds'].every(k=>Number.isSafeInteger(p.data[k as keyof ProfitPeriod]))||
      !/^-?\d{1,40}$/.test(p.contribution)||p.cost!==null&&!/^\d{1,40}$/.test(p.cost))throw Error('Проверьте сохранённые периоды.')
  }
  for(const s of [...b.plans,...(b.proposals??[])]){
    if(!load240(JSON.stringify(s))||s.scope!==shop.costScope||s.store!==shop.id||s.market!==shop.market||
      s.sku!==row.item.sku||s.unit!==row.item.unit)throw Error('Не совпадает версия решения.')
  }
  return b
}
import {archive,equalPeriod} from './bridge253'
function combine(shop:PulseShop,row:Row236,b:Book){
  const m=new Map<string,Sample>()
  const conflicts=new Set<string>()
  for(const sample of b.samples){
    if(m.has(sample.period))conflicts.add(sample.period)
    m.set(sample.period,sample)
  }
  for(const period of conflicts)m.delete(period)
  const verified=archive(shop,row.item)
  if(verified!==null){
    const facts=new Map(verified.map(f=>[f.period,f.data]))
    for(const [period,s] of m){
      const f=facts.get(period)
      if(!f||!equalPeriod(s.data,f))m.delete(period)
    }
  }
  const {item}=row
  // Browser history is a cache: do not trust a stored total over its components.
  const periods=[...m.keys()].sort()
  let prev:Sample|undefined
  for(const period of periods){
    const s=m.get(period)!
    const p=s.data
    const linked=prev&&prev.cost!==null&&Date.parse(period.slice(0,10))-Date.parse(prev.period.slice(-10))===86400000
    const amount=BigInt(p.sales)+BigInt(p.refunds)-BigInt(p.fee)-BigInt(p.delivery)-BigInt(p.ads)-BigInt(p.other)
    const verifiedCost=s.cost!==null&&p.current>=0&&p.qty>=p.current&&p.previous>=0&&
      (!p.previous||(linked&&prev&&p.previous<=prev.data.qty-prev.data.current))
    if(!verifiedCost||amount-BigInt(p.qty-p.current)*BigInt(s.cost??0)+BigInt(p.previous)*BigInt(prev?.cost??0)!==BigInt(s.contribution)){
      m.delete(period)
      prev=undefined
    }else prev=s
  }
  for(let i=0;i<2;i++){
    const period=shop.periods[i],data=item.pair[i],old=m.get(period)
    const contribution=String(i?row.after:row.before)
    const actualCost=i?row.cost:row.beforeCost
    m.set(period,{period,data,contribution,cost:actualCost!=null?String(actualCost):
      old?.contribution===contribution&&JSON.stringify(old.data)===JSON.stringify(data)?old.cost:null})
  }
  return [...m.values()].filter(p=>p.period<=shop.periods[1]).sort((a,b)=>a.period.localeCompare(b.period))
}
export function remember(disk:Disk,shop:PulseShop,row:Row236,plan?:Saved){
  const key=bookKey(shop,row)
  if(!key||!row.ready||row.item.direct||row.cost===null||!shop.profitBasis?.includes(row.item))return false
  const book=read(disk,shop,row)
  const samples=combine(shop,row,book)
  const merged=new Map(samples.map(s=>[s.period,s]))
  for(const s of book.samples)if(s.period>shop.periods[1])merged.set(s.period,s)
  if(plan&&JSON.stringify(book.plans.slice(-1)[0])!==JSON.stringify(plan))book.plans.push(plan)
  const proposals=book.proposals??[]
  const options=[price(row),freight(row),budget(row)].filter(o=>o!==null)
  if(options.length){
    for(const scenario of guard(shop,row,options).list){
      const proposed=save240(shop,row,scenario)
      if(!proposals.some(p=>JSON.stringify(p)===JSON.stringify(proposed)))proposals.push(proposed)
    }
  }
  book.proposals=proposals
  disk.setItem(key,JSON.stringify({...book,samples:[...merged.values()]}))
  return true
}
export function journal(shop:PulseShop,row:Row236,disk?:Disk){
  const book=disk?read(disk,shop,row):{samples:[],plans:[]}
  const samples=combine(shop,row,book)
  const points:Point[]=[],outcomes:Outcome[]=[]
  let newer:Sample|undefined
  for(const s of samples.slice().reverse()){
    if(newer){
      try{
        const v=normalize([s.period,newer.period],[])
        if(v.beforeDays!==v.afterDays||Date.parse(newer.period.slice(0,10))-Date.parse(s.period.slice(-10))!==86400000)break
      }catch{break}
      const plan=book.plans.filter(p=>p.period===s.period).slice(-1)[0]
      if(plan){
        const item={...row.item,pair:[s.data,newer.data] as [ProfitPeriod,ProfitPeriod]}
        const test={...row,item,before:BigInt(s.contribution),after:BigInt(newer.contribution)}
        const period=newer.period
        follow({...shop,periods:[s.period,period],profitBasis:[item]},test,plan,
          actual=>outcomes.unshift({period,kind:plan.kind,expected:BigInt(plan.gain),actual}))
      }
    }
    points.unshift({...s.data,period:s.period,contribution:BigInt(s.contribution),cost:s.cost===null?null:BigInt(s.cost)})
    newer=s
  }
  const entry:Entry={shop,row,points,outcomes,choices:book.plans.map(p=>p.period)}
  return {entry,plans:book.plans,proposals:book.proposals??[]}
}
export function accuracy(outcomes:Outcome[]){
  if(!outcomes.length)return 'Нет сопоставимых результатов выбранных действий.'
  const errors=outcomes.map(o=>o.actual-o.expected)
  const n=BigInt(errors.length)
  const mae=(errors.reduce((v,x)=>v+(x<0n?-x:x),0n)+n/2n)/n
  return 'Сверено: '+outcomes.length+'. Рост вклада: '+outcomes.filter(o=>o.actual>0n).length+'. Средняя абсолютная ошибка: '+rub(mae)+'.'
}
