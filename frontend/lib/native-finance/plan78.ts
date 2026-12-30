export type Offer78={supplier:string;cost:number;capacity:number;production:number;transit:number;acceptance:number;delay:number;refs:string[]}
export type Item78={sku:string;asOf:string;sales:number;days:number;stock:number;incoming:number;safety:number;net:number;target:number;offers:Offer78[];refs:string[]}
export type Pick78={sku:string;supplier:string;qty:number;cost:number;order:string;arrival:string;profit:number;refs:string[]}
import type {PulseShop} from './types'
import type {Insight} from './types250'
import {allocate78} from './fund78'
import {demand78} from './demand78'
import {date78} from './date78'
import {fund78} from './fund78'
import {guard78} from './guard78'
import {backup78} from './backup78'
import {calendar78} from './calendar78'

type Shop=PulseShop & {plan78?:{budget:number;items:Item78[]}}
export function plan78(shops:Shop[]){
  const sections=['Потребность в товаре','Когда заказать','Распределение денег','Лишний запас','Запасной поставщик','Календарь закупок'].map(name=>({name,rows:[] as Insight[]}))
  for(const shop of shops){
    const plan=shop.plan78
    if(!plan?.items.length) continue
    const {items,budget}=plan
    const picks=allocate78(items,budget)
    const parts=[demand78,date78,fund78,guard78,backup78,calendar78]
    parts.forEach((fn,i)=>{
      const rows=fn(items,budget,picks,shop.id)
      if(rows.length)sections[i].rows.push(...rows)
      else sections[i].rows.push({store:shop.id,status:'hold',title:'Нет подтверждённого решения',amount:null,
        detail:'По текущим условиям нет результата для раздела «'+sections[i].name+'».',action:'Проверьте наличие, стоимость, сроки и доступные объёмы.'})
    })
  }
  return sections
}
