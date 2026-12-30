import type {Live} from './types229'
import type {Event234} from './types234'
import {obligations} from './obligations234'
import {daily} from './daily234'
import {gaps} from './gaps234'
import {adjust} from './adjust234'
import {withdraw} from './withdraw234'
import {rubles} from './conditions228'
import {localDay} from './control229'
import {recurring} from './recurring235'

export type Extra={date:string;name:string;sum:string}
export function calendar(edit:Record<string,string>,rows:Live[],storage:number,required:number){
  if(edit.calendar!=='yes')return null
  const today=localDay()
  if(edit.asof!==today||!edit.opening||!edit.floor)throw Error('Укажите сегодняшний остаток после совершённых платежей и резерв. Подтвердите дату остатка.')
  if(edit.failed)throw Error(edit.failed)
  const opening=rubles(edit.opening),floor=rubles(edit.floor)
  const incomes:Event234[]=JSON.parse(edit.incomes||'[]')
  const bills:Extra[]=JSON.parse(edit.extra||'[]')
  const events:Event234[]=[...obligations(rows,today),...incomes,...bills.map((b,i):Event234=>{
    if(!b.name.trim()||!b.date||!b.sum)throw Error('Заполните название, дату и сумму обязательного платежа.')
    return {id:'manual:'+i,label:b.name.trim(),date:b.date,kind:'bill',amount:rubles(b.sum)}
  })]
  if(storage)events.push({id:'storage',label:'Резерв хранения',date:today,kind:'bill',amount:storage})
  const repeats: {id:string;label:string;first:string;sum:string;months:string}[]=JSON.parse(edit.repeats||'[]')
  events.push(...recurring(today,repeats.map(r=>({id:r.id,label:r.label,first:r.first,amount:rubles(r.sum),months:Number(r.months)}))))
  const days=daily(today,opening,events)
  const decision=adjust(days,floor,required)
  return {today,opening,floor,events,days,decision,required}
}
export function finishCalendar(c:ReturnType<typeof calendar>,purchase:number){
  if(!c)return null
  const events=[...c.events]
  if(purchase)events.push({id:'new',label:'Новый план с хранением',date:c.today,kind:'bill',amount:purchase})
  const days=daily(c.today,c.opening,events)
  const owner=withdraw(c.days,c.floor,purchase)
  return {...c,purchase,events,days,owner,windows:gaps(days,c.floor),original:gaps(c.days,c.floor)}
}
