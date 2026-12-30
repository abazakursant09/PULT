import type { Group85 } from './plan85'
import { budget85, type Budget85 } from './budget85'
import type { read86 } from './terms86'
import type { Insight } from './types250'
import { candidate85 } from './candidate85'
import { optimize85 } from './optimize85'
import { days86 } from './days86'
import { base86 } from './net86'
import { audit86 } from './audit86'
import type { Cycle86, Trade86 } from './types86'
import { normalize } from './normalize237'
import { formatDriverMoney as rub } from './money'

// Explicit purchase terms only. Row81.pack describes the product, not the order.
export type Supplier129 = { min:number; pack:number; refs:string[] }
type Lot = Cycle86 & {store:string;sku:string;refs:string[];rule?:Supplier129}
const source = (refs:string[]) => {
  const list = [...new Set(refs.map(x=>x.trim()).filter(Boolean))]
  return list.length ? ' Источник: '+list.join('; ') : ''
}
const horizon = 90

// The relaxed optimum is executable only if every selected minimum is met.
// Branch on a violated minimum: exclude the supplier or reserve its minimum.
function choose(lots:Lot[], cash:bigint, day:number, used:Set<string>) {
  const packs = lots.map(l=>{
    const size=l.rule?.pack ?? 1
    let lo=0, hi=Math.floor(l.max/size)
    while(lo<hi){
      const n=lo+Math.ceil((hi-lo)/2)
      const d=days86(l,n*size,!used.has(l.id),base86)
      if(d && day+d.paid<=horizon) lo=n
      else hi=n-1
    }
    return {...l,max:lo,cost:l.cost*BigInt(size),gain:l.gain*BigInt(size),size}
  })
  let calls=0
  function solve(base:number[],max:number[],free:bigint):number[]|null {
    if (++calls>64) return null
    const q=optimize85(packs.map((p,i)=>({...p,max:max[i]-base[i]})),free)
    if(!q)return null
    const n=q.map((x,i)=>x+base[i])
    const i=n.findIndex((x,j)=>x>0 && x*packs[j].size<(packs[j].rule?.min??0))
    if(i<0)return n
    const without=solve(base,max.map((m,j)=>i===j?0:m),free)
    const min=Math.ceil(packs[i].rule!.min/packs[i].size)
    const cost=BigInt(min)*packs[i].cost
    if(!without || min>max[i] || cost>free)return without
    const withMin=solve(base.map((x,j)=>i===j?min:x),max,free-cost)
    if(!withMin)return null
    const gain=(a:number[])=>a.reduce((s,x,j)=>s+BigInt(x)*packs[j].gain,0n)
    return gain(withMin)>gain(without)?withMin:without
  }
  return solve(packs.map(()=>0),packs.map(p=>p.max),cash)?.map((x,i)=>x*packs[i].size)
}

export function track129(groups:Group85[],budget:Budget85|null,terms:ReturnType<typeof read86>,first:Insight[][]):Insight[] {
  if(!groups.length)return []
  const periods=groups[0].shop.periods
  const prefix=periods.join(' → ')+' · '
  const stop=(action:string):Insight[]=>[{title:'Закупки приостановлены',status:'hold',amount:null,
    detail:prefix+'Общий план не подтверждён.'+source(groups.flatMap(g=>g.current.flatMap(r=>r.refs))),action}]
  if(groups.some(g=>g.duplicate || !g.shop.id || g.shop.periods.join('|')!==periods.join('|') ||
      new Set(g.current.map(r=>r.sku)).size!==g.current.length) ||
      new Set(groups.map(g=>g.shop.id)).size!==groups.length)return stop('Уберите дубли и сверьте периоды магазинов.')
  if(!budget || ![budget.cash,budget.buffer,budget.payments,budget.returns].every(x=>typeof x==='bigint' && x>=0n))
    return stop('Укажите бюджет, платежи и резервы.')
  const {available}=budget85(budget)
  if(!available || first[4]?.some(r=>['Риск кассового разрыва','Не хватает на резерв'].includes(r.title)))
    return stop('Сначала покройте платежи и резервы.')
  let days:number
  try {const d=normalize(periods,[]); days=Math.max(d.beforeDays,d.afterDays)}
  catch {return stop('Нужны два сопоставимых периода.')}
  const lots:Lot[]=[], holds:Insight[]=[]
  for(const {shop,current,before} of groups)for(const r of current){
    const store=shop.id, sku=r.sku, old=before.get(sku), timing=terms[store]
    const rule=(r as typeof r & {supplier129?:Supplier129}).supplier129
    const refs=[...(old?.refs??[]),...r.refs,...(rule?.refs??[])]
    const hold=(action:string)=>holds.push({store,sku,status:'hold',amount:null,title:'Заказ не подтверждён',
      detail:prefix+'Не передавайте заказ поставщику.'+source(refs),action})
    if(!old || old.period!==periods[0] || r.period!==periods[1]){hold('Сверьте периоды SKU.');continue}
    const lot=candidate85(r,old)
    if(typeof lot==='string'){hold(lot);continue}
    if(!timing || timing.length!==2 || !timing.every(x=>Number.isSafeInteger(x)&&x>=0&&x<=365)){
      hold('Укажите дни поставки и задержку выплаты.');continue
    }
    if(rule && (!Number.isSafeInteger(rule.min)||rule.min<0||!Number.isSafeInteger(rule.pack)||rule.pack<1||
      !rule.refs?.some(x=>x.trim())||Math.floor(lot.max/rule.pack)*rule.pack<rule.min||rule.pack>lot.max)){
      hold('Сверьте минимум и кратность поставщика с допустимым объёмом '+lot.max+' шт.');continue
    }
    lots.push({...lot,store,id:JSON.stringify([store,sku]),refs,rule,days,lead:timing[0],lag:timing[1],shipping:null})
  }
  if(!lots.length)return holds
  const confirmed=lots.filter(l=>l.rule)
  const pool=(confirmed.length?confirmed:lots).sort((a,b)=>a.id.localeCompare(b.id))
  const preview=!confirmed.length
  const trades:Trade86[]=[], active=new Map<string,Trade86>(), used=new Set<string>()
  let cash=available,day=0,spent=0n,gain=0n
  while(day<horizon){
    const free=pool.filter(l=>!active.has(l.id))
    const q=choose(free,cash,day,used)
    if(!q)return stop('Сократите набор: точный подбор партий не завершён.')
    for(const [i,l] of free.entries()){
      const n=q[i]
      if(!n)continue
      const d=days86(l,n,!used.has(l.id),base86)!
      const t={id:l.id,n,order:day,sale:day+d.sale,paid:day+d.paid,spend:l.cost*BigInt(n),gain:l.gain*BigInt(n)}
      active.set(l.id,t); used.add(l.id); trades.push(t)
      cash-=t.spend;spent+=t.spend;gain+=t.gain
    }
    if(!active.size)break
    day=Math.min(...Array.from(active.values(),t=>t.paid))
    for(const [id,t] of active)if(t.paid===day){cash+=t.spend+t.gain;active.delete(id)}
  }
  if(!audit86(pool,available,horizon,base86,{policy:'gain',trades,cash,spent,gain}))
    return stop('Сверьте повторные списания и даты выплат.')
  const cards:Insight[]=[]
  trades.sort((a,b)=>a.order-b.order || (a.gain===b.gain?0:a.gain>b.gain?-1:1))
  for(const l of lots){
    const list=trades.filter(t=>t.id===l.id)
    const scope={store:l.store,sku:l.sku,amount:null}
    if(!l.rule)holds.push({...scope,status:'hold',title:'Нужны условия поставщика',
      detail:prefix+'Предел спроса: '+l.max+' шт. Упаковка товара не задаёт кратность заказа.'+source(l.refs),
      action:'Подтвердите минимальную партию и кратность по предложению поставщика.'})
    if(!list.length){
      if(l.rule)holds.push({...scope,status:'check',title:'Отложить закупку',detail:prefix+'Партия не вошла в лимит или срок.'+source(l.refs),
        action:'Сверьте цену, минимальную партию и срок выплаты.'})
      continue
    }
    const t=list[0]
    cards.push({...scope,status:'model',title:(preview?'Оценка спроса':'Приоритет закупки')+' · '+t.n+' шт.',
      detail:prefix+'День '+t.order+': '+rub(t.spend)+'. Поставка '+l.lead+' дн., продажа к дню '+t.sale+
        ', выплата к дню '+t.paid+'. '+(l.rule?'Минимум '+l.rule.min+', кратность '+l.rule.pack+'.':'Без условий поставщика — не заказ.')+source(l.refs),
      action:'Вклад первой партии '+rub(t.gain)+'. Повторять только после поступления денег.'})
  }
  if(!trades.length)return holds
  const refs=source(pool.filter(l=>used.has(l.id)).flatMap(l=>l.refs))
  const calendar=new Map<number,{out:bigint;income:bigint}>()
  for(const t of trades){
    for(const d of [t.order,t.paid])if(!calendar.has(d))calendar.set(d,{out:0n,income:0n})
    calendar.get(t.order)!.out+=t.spend
    calendar.get(t.paid)!.income+=t.spend+t.gain
  }
  let balance=available
  const events=[...calendar].sort(([a],[b])=>a-b).map(([d,e])=>{
    balance+=e.income-e.out
    return 'День '+d+': +'+rub(e.income)+' − '+rub(e.out)+' → '+rub(balance)
  })
  const initial=trades.filter(t=>!t.order).reduce((s,t)=>s+t.gain,0n)
  return [{status:'model',amount:null,title:'Оборот за 90 дней'+(preview?' · только сценарий':''),
    detail:prefix+'Спрос −10%. После резервов '+rub(available)+'. Вклад первого дня '+rub(initial)+
      ', последующих заказов '+rub(gain-initial)+'. Подбор по каждой дате, не максимум за весь срок.'+refs,
    action:'Один бюджет. Не складывайте с планом запасов и не выводите деньги в обороте.'},
    ...holds,...cards.sort((a,b)=>trades.findIndex(t=>t.id===JSON.stringify([a.store,a.sku]))-
      trades.findIndex(t=>t.id===JSON.stringify([b.store,b.sku]))),
    {status:'model',amount:null,title:'Календарь выплат и закупок',detail:prefix+events.join('; ')+'.'+refs,
      action:'Сначала сверяйте выплату, затем оплачивайте заказ. День 0 — начало сценария.'}]
}
