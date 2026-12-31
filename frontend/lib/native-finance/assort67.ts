import type {PulseShop} from './types'
import type {Row70,Past70} from './input70'
import {profit70} from './profit70'
import {drag70} from './drag70'
import {price70} from './price70'
import {ads70} from './ads70'
import {demand70} from './demand70'
import {history68,scope68,values68} from './settings68'
import {skuUnitPrice} from './money'
import type {Product66} from './margin66'
import type {Insight} from './types250'
import {read66} from './cost66'
import {formatDriverMoney as rub,roundDriverDivision} from './money'
import {campaign67} from './campaign67'
import {rank67} from './rank67'
import {loss67} from './loss67'
import {price67} from './price67'
import {ads67} from './ads67'
import {capital68} from './capital68'
import {plan67} from './plan67'
import {focusPlan399} from './links399'

type Item = Product66 & {ads?:number|null;freight?:number;hasReturns?:boolean;previous67?:Item}
type Disk=Pick<Storage,'getItem'|'setItem'>
function net(item:Item,cost:bigint|null){
  if(!item.complete||item.missing.length||item.hasReturns||!item.refs.length||cost===null||!item.qty||item.qty<1||
    !Number.isSafeInteger(item.qty)||!Number.isSafeInteger(item.amount)||!item.sales||item.sales<0||
    !Number.isSafeInteger(item.sales)||item.amount===null||item.amount>item.sales)return null
  return BigInt(item.amount)-cost*BigInt(item.qty)
}
export function assort67(shops:PulseShop[],disk?:Disk){
  const rows:Row70[]=[]
  const blocked=new Set<string>()
  const proof=new Map<string,string>()
  const changes=new Map<string,string>()
  const checks=new Map<string,string>()
  const key=(r:{store?:string;sku?:string})=>JSON.stringify([r.store,r.sku])
  for(const shop of shops){
    const items=(shop as PulseShop&{items66?:Item[]}).items66??[]
    const counts=new Map<string,number>()
    const forecasts=new Map<string,Map<string,bigint>>()
    for(const i of items)counts.set(i.sku,(counts.get(i.sku)??0)+1)
    for(const i of items){
      if(!i.sku.trim()||counts.get(i.sku)!==1||i.period!==shop.periods[1]){blocked.add(shop.id);continue}
      const cost=disk?read66(disk,shop,i.sku):null
      const prior=i.previous67
      const previous=prior&&prior.sku===i.sku&&prior.period===shop.periods[0]?net(prior,cost):null
      const missing=[...i.missing]
      if(cost===null)missing.push('себестоимость за штуку')
      if(i.hasReturns)missing.push('связь возвратов с себестоимостью исходной продажи')
      const input={store:shop.id,sku:i.sku,period:i.period,net:net(i,cost),qty:i.qty,sales:i.sales!=null&&Number.isSafeInteger(i.sales)?BigInt(i.sales):null,
        cost,ads:i.ads!=null&&Number.isSafeInteger(i.ads)&&i.ads>=0?BigInt(i.ads):null,previous,missing}
      const past:Past70[]=[]
      for(const old of (i as Item&{past70?:Item[]}).past70??[]){
        if(!old.complete||old.hasReturns||cost===null||!old.qty||old.qty<1||!Number.isSafeInteger(old.qty)||
          !old.sales||old.sales<=0||!Number.isSafeInteger(old.sales)||old.amount===null||
          !Number.isSafeInteger(old.amount)||old.amount>old.sales||old.period>=i.period)continue
        const [a,b]=old.period.split('/').map(Date.parse)
        if(!Number.isFinite(a)||!Number.isFinite(b)||b<a)continue
        const day=(d:number)=>new Date(d).toISOString().slice(0,10)
        const period=day(2*a-b-86400000)+'/'+day(a-86400000)
        if(!forecasts.has(period)){
          const plans=history68([{...shop,periods:[period,old.period]}],disk)
          forecasts.set(period,new Map(plans.map(p=>[JSON.stringify([p.sku,p.units,String(p.cost)]),p.gain])))
        }
        past.push({period:old.period,qty:old.qty,sales:BigInt(old.sales),net:BigInt(old.amount)-cost*BigInt(old.qty),
          ads:old.ads!=null&&Number.isSafeInteger(old.ads)&&old.ads>=0?BigInt(old.ads):null,
          forecast:forecasts.get(period)?.get(JSON.stringify([i.sku,old.qty,String(cost)]))??null})
      }
      rows.push({...input,market:shop.market,past})
      if(prior&&previous!==null&&input.net!==null&&cost!==null){
        const parts:[string,bigint][]=[['продажи',BigInt(i.sales!)-BigInt(prior.sales!)],
          ['себестоимость объёма',cost*(BigInt(prior.qty!)-BigInt(i.qty!))]]
        for(const [field,label] of [['freight','доставка'],['ads','реклама']] as const){
          if(Number.isSafeInteger(i[field])&&Number.isSafeInteger(prior[field]))
            parts.push([label,BigInt(prior[field]!)-BigInt(i[field]!)])
        }
        parts.push(['остальные начисления',input.net-previous-parts.reduce((a,b)=>a+b[1],0n)])
        const diff=parts.filter(p=>p[1]!==0n).sort((a,b)=>a[1]<b[1]?-1:a[1]>b[1]?1:0)
        if(diff.length)changes.set(key(input),'Вклад статей: '+diff.map(([k,v])=>k+' '+rub(v,true)).join('; ')+'.')
        if(diff.length&&diff[0][1]<0n){
          const [driver,impact]=diff[0]
          const advice:Record<string,string>={
            'доставка':'сравните число доставок и списание за одну операцию, отдельно по возвратам',
            'продажи':'сравните выкупы и среднюю цену после скидок',
            'реклама':'сверьте расход кампаний и связанные с ними выкупы',
            'себестоимость объёма':'сверьте количество проданных единиц с возвратами',
          }
          checks.set(key(input),'Сначала '+(advice[driver]??'проверьте удержания и корректировки по строкам отчёта')+
            '. Влияние статьи «'+driver+'»: '+rub(impact)+'. ')
        }
      }
      proof.set(key(input),[...i.refs,...(previous!==null&&prior?prior.refs:[])].join('; '))
    }
  }
  const capital=capital68(shops,rows,disk,changes)
  const drivers=new Map(rows.map(r=>[key(r),r]))
  for(const shop of shops){
    const items=(shop as PulseShop & {items66?:Item[]}).items66??[]
    const priced=new Map(items.map(i=>[i.sku,i]))
    for(const item of items){
      const id=key({store:shop.id,sku:item.sku}),prior=item.previous67
      if(!checks.get(id)?.includes('«продажи»')||!prior?.sales||!item.sales||!item.qty||item.qty!==prior.qty)continue
      const price=(v:number)=>rub(roundDriverDivision(BigInt(v),BigInt(item.qty!)))
      checks.set(id,'Выкупы не изменились: '+item.qty+' шт. Средняя сумма продажи: '+price(prior.sales)+' → '+price(item.sales)+'. Сверьте цены и скидки в заказах. ')
    }
    for(const line of capital.extra[5].rows){
      if(line.store!==shop.id||!line.sku||!line.action.includes('«продажи»'))continue
      const current=priced.get(line.sku),before=current?.previous67
      const r=drivers.get(key(line))
      if(!r?.qty||r.previous==null||!current?.sales||!before?.sales||before.qty!==r.qty||before.sales<=current.sales)continue
      const units=BigInt(r.qty)
      const price=(sales:number)=>rub(roundDriverDivision(BigInt(sales),units))
      line.detail+='\nВыкупы: '+r.qty+' шт. в обоих периодах. Средняя сумма продажи: '+price(before.sales)+' → '+price(current.sales)+' за штуку.'
      line.action='Проверьте цену и скидки продавца в строках продаж. При том же количестве выкупов продажи снизились на '+
        rub(BigInt(before.sales)-BigInt(current.sales))+'. Скидка как причина пока не подтверждена.'
    }
  }
  const enrich=(list:Insight[])=>list.map(r=>({...r,detail:r.detail+(proof.get(key(r))?' Источник: '+proof.get(key(r)):'')}))
  const plan=plan67(rows.slice()).map(r=>{
    const id=key(r),check=checks.get(id)
    return {...r,detail:changes.has(id)?r.detail.replace(' Причина не установлена.','')+'\n'+changes.get(id):r.detail,
      action:check?check+r.action.replace('Сверьте выкупы и расходы. ',''):r.action}
  })
  const ads=[...shops.flatMap(s=>campaign67(s,rows)),...ads67(rows.slice())]
  const scope=scope68(shops)
  const [tax,fixed,other]=values68(disk,scope?'owner70:'+scope:null).map(skuUnitPrice)
  const owner=profit70(rows.filter(r=>!blocked.has(r.store)),shops.map(s=>s.id),tax,fixed,other)
  return [...[rank67(rows.slice()),loss67(rows.slice()),price67(rows.slice()),ads,capital.plan,focusPlan399(plan)]
    .map((results,i)=>({name:['Рейтинг товаров','Скрытые убытки','Тест цены','Реклама по SKU','Бюджет закупки','План по товарам'][i],rows:enrich(results)})),
    ...capital.extra.map((s,i)=>i===5?{...s,rows:enrich(s.rows)}:s),
    {name:'Итог собственника',rows:owner},
    {name:'Потери ассортимента',rows:enrich(drag70(rows))},
    {name:'Цена и выкупы',rows:enrich(price70(rows))},
    {name:'Эффект рекламы',rows:enrich(ads70(rows))},
    {name:'Спрос по сезонам',rows:enrich(demand70(rows))}]
}
