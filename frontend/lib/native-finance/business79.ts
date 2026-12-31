export type Lane79={store:string;market:string;sku:string;product:string;stock:number;cost:number;net:number;capacity:number;pay:string;history:{sales:number;days:number;out:number;promo:number;promoDays:number}[];season:number;pastPlan:number;pastActual:number;pastProfit:number;expectedProfit:number;idle:number;exits:{name:string;value:number}[];refs:string[]}
export type Plan79={budget:number;opening:number;reserve:number;flows:{day:string;amount:number}[];pool:Record<string,number>;lanes:Lane79[]}
export type Decision79=Lane79 & {forecast:number;shared:number;buy:number}
import type {Insight} from './types250'
import type {PulseShop} from './types'
import {predict79} from './forecast79'
import {share79} from './pool79'
import {invest79} from './capital79'
import {safe79} from './cash79'
import {forecast79} from './forecast79'
import {pool79} from './pool79'
import {capital79} from './capital79'
import {cash79} from './cash79'
import {slow79} from './slow79'
import {learn79} from './learn79'
type Slice=Omit<Plan79,'lanes'> & {cycle:string;market:string;lanes:Lane79[]}
type Shop=PulseShop & {business79?:Slice}
export function business79(shops:Shop[]){
  const sections=['Спрос без акций','Общий склад','Бюджет собственника','Деньги по датам','Медленные товары','Точность плана'].map(name=>({name,rows:[] as Insight[]}))
  const parts=shops.flatMap(s=>s.business79?[{id:s.id,data:s.business79}]:[])
  const hold=(detail:string)=>{
    sections.forEach(s=>s.rows.push({title:'Общий план не рассчитан',amount:null,status:'hold',detail,action:'Сверьте цикл, три площадки, общий остаток и календарь денег.'}))
    return sections
  }
  if(!parts.length)return sections
  const common=({cycle,budget,opening,reserve,flows,pool}:Slice)=>JSON.stringify({cycle,budget,opening,reserve,flows,pool})
  const first=parts[0].data
  if(parts.length!==3||new Set(parts.map(p=>p.data.market)).size!==3||
    parts.some(p=>common(p.data)!==common(first)))return hold('Нужны согласованные данные WB, Ozon и Яндекс Маркета за один цикл.')
  const lanes=parts.flatMap(({id,data})=>data.lanes.map(l=>({...l,store:id})))
  const plan:Plan79={...first,lanes}
  const start:Decision79[]=[]
  for(const l of lanes){
    const forecast=predict79(l)
    if(forecast==null)return hold('Недостаточно дней обычных продаж для '+l.sku)
    start.push({...l,forecast,shared:0,buy:0})
  }
  const rows=invest79(plan,share79(plan,start))
  if(!safe79(plan,rows)||rows.reduce((a,r)=>a+r.cost*r.buy,0)>plan.budget||
    Object.entries(plan.pool).some(([k,n])=>rows.reduce((a,r)=>a+(r.product===k?r.shared:0),0)>n)||
    rows.some(r=>r.shared+r.buy>Math.max(0,r.forecast-r.stock)||r.buy>r.capacity))return hold('Нарушено ограничение денег или товара.')
  const blocks=[forecast79,pool79,capital79,cash79,slow79,learn79]
  blocks.forEach((fn,i)=>{
    const cards=fn(plan,rows)
    for(const card of cards)sections[i].rows.push(card.sku?card:{...card,store:undefined})
  })
  return sections
}
