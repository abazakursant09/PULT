import type {Econ82,Shop82} from './economy82'
import type {Insight} from './types250'
import type {Lot85} from './types85'
import {budget85,parse85,type Budget85} from './budget85'
import {candidate85} from './candidate85'
import {optimize85} from './optimize85'
import {ratio85} from './roi85'
import {formatDriverMoney as rub} from './money'

export const fields85=['cash','payments','returns','buffer'] as const
export function key85(shops:Shop82[]){
  const ids=shops.filter(s=>s.native81?.length).map(s=>s.costScope&&s.id&&s.market?
    JSON.stringify([s.costScope,s.market,s.id,s.periods]):'').sort()
  return ids.length&&ids.every(Boolean)?'budget85:'+JSON.stringify(ids):''
}
export function read85(key:string,disk?:Pick<Storage,'getItem'>):Budget85|null{
  try{
    const raw=JSON.parse(key&&disk?.getItem(key)||'null')
    if(!Array.isArray(raw)||raw.length!==4||raw.some(x=>typeof x!=='string'))return null
    const [cash,payments,returns,buffer]=raw.map(parse85)
    if(cash==null||payments==null||returns==null||buffer==null)return null
    return {cash,payments,returns,buffer}
  }catch{return null}
}
export type Group85={shop:Shop82;current:Econ82[];before:Map<string,Econ82>;duplicate:boolean}
type Item=Lot85&{store:string;market:string;source:string}
export function plan85(groups:Group85[],b:Budget85|null){
  const overview:Insight[]=[],orders:Insight[]=[],skip:Insight[]=[]
  const result=[overview,orders,skip]
  const pause=(why:string)=>{
    overview.push({status:'hold',title:'План закупок не рассчитан',detail:why,amount:null,action:'Сначала проверьте исходные данные. Заказ не отправляется.'})
    return result
  }
  if(!groups.length)return result
  if(groups.some(g=>g.duplicate)||new Set(groups.map(g=>g.shop.id)).size!==groups.length)
    return pause('Повтор магазина или SKU за период. Сверьте выгрузки.')
  if(new Set(groups.map(g=>g.shop.periods.join('|'))).size!==1)
    return pause('Для общего бюджета нужны одинаковые периоды во всех магазинах.')
  const lots:Item[]=[]
  for(const {shop,current,before} of groups)for(const r of current){
    const old=before.get(r.sku)
    const lot=candidate85(r,old)
    const source=' Источник: '+[...new Set([...(old?.refs??[]),...r.refs])].join('; ')
    if(typeof lot==='string'){
      skip.push({store:shop.id,sku:r.sku,title:'Вне расчёта',amount:null,status:'hold',
        detail:r.period+' · Закупка не подтверждена.'+source,action:r.reason||lot})
    }else lots.push({...lot,store:shop.id,market:shop.market,source})
  }
  if(!b)return pause('Задайте общую сумму и три резерва. Если обязательств нет, укажите 0.')
  const {available,reserve,shortage}=budget85(b)
  lots.sort((a,b)=>a.store.localeCompare(b.store)||a.sku.localeCompare(b.sku))
  const qty=optimize85(lots,available)
  if(!qty)return pause('Слишком много сочетаний цен и количеств для точного расчёта. Уточните лимит или сократите набор товаров.')
  const totals=new Map<string,bigint>()
  let spent=0n,gain=0n,units=0
  const missing=skip.length
  lots.forEach((l,i)=>{
    const n=qty[i],cost=BigInt(n)*l.cost,extra=BigInt(n)*l.gain
    spent+=cost
    gain+=extra
    units+=n
    const market=({ozon:'Ozon',wildberries:'WB',yandex:'ЯМ'} as Record<string,string>)[l.market]??l.market
    totals.set(market,(totals.get(market)??0n)+cost)
    const detail='Меньший объём продаж: '+l.demand+' шт. При снижении на 10% и остатке '+l.stock+' шт. можно докупить до '+l.max+' шт.\nВклад с одной продажи: '+rub(l.gain)+'. '
    if(!n)skip.push({sku:l.sku,store:l.store,status:'check',amount:null,title:'Отложить закупку',
      detail:detail+'Цена единицы: '+rub(l.cost)+'.'+l.source,action:'В рамках общего лимита товар не вошёл в план. Не используйте деньги из резерва.'})
    else orders.push({sku:l.sku,store:l.store,title:'Закупить '+n+' шт. · '+rub(cost),status:'model',amount:extra,
      detail:detail+'План: '+n+' × '+rub(l.cost)+' = '+rub(cost)+'. Дополнительный вклад '+rub(extra,true)+' ('+ratio85(extra,cost)+').'+l.source,
      action:'Проверьте срок поставки, минимальную партию и фактическую цену до заказа.'})
  })
  orders.sort((a,b)=>a.amount===b.amount?0:a.amount!>b.amount!?-1:1)
  const byMarket=[...totals].map(([m,c])=>m+': '+rub(c)).join(' · ')
  overview.push({status:shortage>0n?'check':lots.length?'model':'hold',amount:null,title:shortage>0n?'Не хватает '+rub(shortage):!lots.length?'Нет подтверждённых закупок':'Закупить '+units+' шт. на '+rub(spent),
    detail:groups[0].shop.periods[1]+' · Деньги: '+rub(b.cash)+'. Защищено: '+rub(reserve)+'. Доступно: '+rub(available)+'.\n'+
      (byMarket?byMarket+'\n':'')+'В плане: '+orders.length+' SKU. Отложено по бюджету: '+(lots.length-orders.length)+'. Вне расчёта: '+missing+'. Свободно сверх резерва: '+rub(available-spent)+'.'+
      (orders.length?'\nДополнительный вклад при продаже партии: '+rub(gain,true)+' ('+ratio85(gain,spent)+'). До налогов и постоянных расходов.':''),
    action:shortage>0n?'Сначала покройте обязательства и резерв. Закупки остановлены.':orders.length?'Откройте «Состав закупки». Сверьте цены и сроки до заказа.':'Проверьте раздел «Отложено и почему».'})
  return result
}
