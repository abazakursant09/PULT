import type {Input,Option,Plan} from './types228'
import type {Review} from './strategy232'
import {rubles} from './conditions228'
import {cash} from './cash233'
import {capital} from './capital233'
import {payment} from './payment233'
import {timing} from './timing233'
import {bulk} from './bulk233'
import {optimize} from './optimize233'

export const fields233={
  days233:'До возврата денег, дней',rate233:'Стоимость денег, % годовых',daily233:'Хранение, ₽ за ед. в день',
  reserve233:'Неприкосновенный запас, ₽',bills233:'Прочие платежи, ₽',billDay233:'День платежа',
  receipts233:'Подтверждённое поступление, ₽',receiptDay233:'День поступления',
  delay233:'Отсрочка, дней',fee233:'Наценка на отложенную часть, %',slack233:'Можно ждать, дней'
}
export function settings233(edit:Record<string,string>,free:number){
  if(edit.finance!=='yes')return null
  function read(k:keyof typeof fields233,integer=false){
    const v=edit[k]?.trim()
    if(!v)throw Error('Укажите: '+fields233[k]+'. Если нет расходов или поступлений, введите 0.')
    if(!integer)return rubles(v)
    if(!/^\d{1,4}$/.test(v))throw Error('Укажите целое число дней: '+fields233[k])
    return Number(v)
  }
  const days=read('days233',true),bps=read('rate233'),daily=read('daily233')
  if(!days)throw Error('Срок возврата денег должен быть не меньше дня.')
  const safe=cash(free,read('reserve233'),read('bills233'),read('receipts233'),read('billDay233',true),read('receiptDay233',true))
  return {safe,days,bps,daily,delay:read('delay233',true),fee:read('fee233'),slack:read('slack233',true)}
}
export function finance233(settings:ReturnType<typeof settings233>,input:Input,groups:Option[][],before:Plan,choices:Review['choices']){
  if(!settings)return null
  const {safe,days,bps,daily,delay,fee,slack}=settings
  const result=input.budget&&groups.length?optimize(groups,input,days,bps,daily):{plan:{orders:[],gain:0,cost:0},net:0,roi:null}
  const plan=result.plan
  const qty=plan.orders.flatMap(o=>o.lines).reduce((s,l)=>s+l.qty,0)
  const carry=capital(plan.cost,qty,days,bps,daily)
  if(plan.cost+carry.storage>safe.limit||plan.gain-carry.total!==result.net)throw Error('Проверьте сумму заказа и расходов на хранение.')
  const terms=plan.cost?payment(plan.cost,days,bps,delay,fee).sort((a,b)=>a.total-b.total):[]
  const dates=choices.map(c=>({...c,...timing(c.current,c.next,c.qty,c.days,slack,bps,daily)}))
  const tiers=input.budget?bulk(input,days,bps,daily):[]
  return {...result,safe,carry,terms,dates,tiers,days,delay,before,slack,daily}
}
export type Finance233=NonNullable<ReturnType<typeof finance233>>
