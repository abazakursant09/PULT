import type {Group85} from './plan85'
import {budget85,type Budget85} from './budget85'
import {candidate85} from './candidate85'
import type {Cycle86,Result86,Policy86} from './types86'
import type {Terms86} from './terms86'
import type {Insight} from './types250'
import {base86,stress86} from './net86'
import {compare86} from './compare86'
import {optimize85} from './optimize85'
import {days86} from './days86'
import {formatDriverMoney as rub} from './money'
const names:Record<Policy86,string>={roi:'Отдача на рубль',speed:'Скорость оборота',gain:'Вклад на штуку'}
const day=(period:string)=>(Date.parse(period.slice(-10))-Date.parse(period.slice(0,10)))/86400000+1
type Meta={store:string;sku:string;source:string}
export function benchmark86(lots:Cycle86[],cash:bigint,h:number){
  const choices=lots.map(l=>{
    let lo=0,hi=l.max
    while(lo<hi){
      const n=Math.ceil((lo+hi)/2)
      const when=days86(l,n,true,base86)
      if(when&&when.paid<=h)lo=n
      else hi=n-1
    }
    return {...l,sku:l.id,max:lo}
  })
  const q=optimize85(choices,cash)
  return q?q.reduce((sum,n,i)=>sum+BigInt(n)*choices[i].gain,0n):null
}
function calendar(plan:Result86,start:bigint):Insight[]{
  let free=start
  const days=new Map<number,{spent:bigint;received:bigint;units:number;orders:number}>()
  function event(d:number){
    if(!days.has(d))days.set(d,{spent:0n,received:0n,units:0,orders:0})
    return days.get(d)!
  }
  for(const t of plan.trades){
    event(t.paid).received+=t.spend+t.gain
    const now=event(t.order)
    now.spent+=t.spend
    now.units+=t.n
    now.orders++
  }
  return [...days].sort(([a],[b])=>a-b).map(([d,v]):Insight=>{
    const before=free
    free+=v.received-v.spent
    return {title:'День '+d+' · '+(v.orders?v.units+' шт.':'Поступление'),status:'model',amount:null,
      detail:'Свободно к началу дня: '+rub(before)+'. Возврат капитала с вкладом: '+rub(v.received)+
      '.\nЗакупки: '+rub(v.spent)+' · партий: '+v.orders+'. Остаток после закупок: '+rub(free)+'.',
      action:v.spent?'Сначала подтвердите поступление денег. При задержке перенесите заказ.':'Сверьте фактическую выплату до нового заказа.'}
  })
}
export function turnover86(groups:Group85[],b:Budget85|null,terms:Terms86){
  const out:Insight[][]=[[],[],[],[],[]]
  const hold=(action:string)=>out.map(()=>[{title:'План оборота не рассчитан',action,detail:'Ожидаемые выплаты не считаются доступными деньгами.',status:'hold',amount:null} as Insight])
  if(!groups.length)return out
  if(!b||!budget85(b).available)return hold('В разделе «Общий лимит закупок» укажите деньги и резервы. Для закупки нужен свободный остаток.')
  if(groups.some(g=>g.duplicate)||new Set(groups.map(g=>g.shop.id)).size!==groups.length||
    new Set(groups.map(g=>g.shop.periods.join('|'))).size!==1)return hold('Уберите дубли и сверьте два одинаковых периода по магазинам.')
  const {available,reserve}=budget85(b)
  const lots:Cycle86[]=[],meta=new Map<string,Meta>()
  let missing=0,unknown=0
  for(const {shop,current,before} of groups)for(const r of current){
    const old=before.get(r.sku)
    const l=candidate85(r,old)
    if(typeof l==='string'||!old){missing++;continue}
    const timing=terms[shop.id]
    if(!timing){unknown++;continue}
    const id=JSON.stringify([shop.id,r.sku])
    const shipping=[old,r].map(p=>p.logistics!=null&&p.logistics>=0&&p.qty?BigInt(Math.ceil(p.logistics/p.qty)):null)
    const [a,z]=shipping
    lots.push({...l,id,days:Math.max(day(r.period),day(old.period)),lead:timing[0],lag:timing[1],
      shipping:a==null||z==null?null:a>z?a:z})
    meta.set(id,{store:shop.id,sku:r.sku,source:' Источник: '+[...new Set([...old.refs,...r.refs])].join('; ')})
  }
  if(!lots.length)return hold(unknown?'Укажите срок поставки и задержку выплаты хотя бы для одного магазина с подтверждёнными товарами.':'Нужны две сопоставимые выгрузки с выкупами, остатком и положительным вкладом после себестоимости.')
  lots.sort((a,b)=>a.id.localeCompare(b.id))
  for(const h of [90,60,30]){
    const normal=compare86(lots,available,h,base86,true)
    const stress=compare86(lots,available,h,stress86,true)
    if(!normal||!stress)return hold('Не сошлась проверка движения денег. Проверьте сроки и суммы.')
    const {best,single,plans}=normal
    const exact=benchmark86(lots,available,h)
    const baseline=exact??single.gain
    const delta=best.gain-baseline
    const initial=best.trades.filter(t=>t.order===0).reduce((sum,t)=>sum+t.gain,0n)
    const title=h+' дней · '+(best.trades.length?names[best.policy]:'Без закупок')
    const count=best.trades.filter(t=>t.order>0).length
    out[0].push({title,status:'model',amount:delta,
      detail:'Свободно: '+rub(available)+'. Защищено: '+rub(reserve)+'.\nОдна закупка ('+(exact==null?'из трёх правил':'точный подбор')+'): '+rub(baseline)+
      '. С повторными закупками: '+rub(best.gain)+'. Разница: '+rub(delta,true)+'.\nВклад первого заказа в этом плане: '+rub(initial)+'. Остальных: '+rub(best.gain-initial)+'.\nК концу срока в обороте: '+rub(best.cash)+
      '. Партий после первого дня: '+count+'.\nВ расчёте: '+lots.length+' SKU. Без сроков: '+unknown+'. Не прошли отбор: '+missing+'.',
      action:delta>0n?'Сначала проверьте начальный заказ и дату первой выплаты. Не вкладывайте резерв.':'Повторная закупка не даёт преимущества в этот срок.'})
    out[3].push({title:h+' дней · стресс',status:'model',amount:null,
      detail:'Спрос −25%, выплаты на 7 дней позже, логистика +20%, дополнительные возвраты — резерв 5% от поступления.\nПри пересчёте закупок вклад: '+rub(stress.best.gain)+
      '. Изменение к обычному плану: '+rub(stress.best.gain-best.gain,true)+'. Денег на конец: '+rub(stress.best.cash)+
      '. Без известной логистики исключено: '+lots.filter(l=>l.shipping==null).length+'.',
      action:'Это новый план при ухудшении условий, не оценка убытка по уже заказанным партиям.'})
    out[4].push({title:h+' дней · три правила',status:'model',amount:null,
      detail:plans.map(p=>names[p.policy]+': вклад '+rub(p.gain)+', сумма закупок за все циклы '+rub(p.spent)+'.').join('\n'),
      action:'Сравнение трёх правил при одинаковом бюджете. Оборот закупок может быть больше стартовой суммы.'})
    if(h!==90)continue
    out[1]=calendar(best,available)
    for(const t of best.trades){
      const {sku,store,source}=meta.get(t.id)!
      out[2].push({store,sku,status:'model',title:'День '+t.order+' · '+t.n+' шт.',amount:t.gain,
        detail:'Закупка: '+rub(t.spend)+'. Продажа партии до дня '+t.sale+'. День поступления: '+t.paid+
          '.\nВернётся с вкладом: '+rub(t.spend+t.gain)+'. Из них вклад: '+rub(t.gain)+'.'+source,
        action:'Проверьте остаток, наличие денег и срок поставки перед заказом.'})
    }
    if(!out[1].length)for(const i of [1,2])out[i].push({title:'Нет закупок',amount:null,status:'check',
      detail:'Нет доступной партии с поступлением в пределах срока.',action:'Проверьте сроки и лимит.'})
  }
  return out
}
