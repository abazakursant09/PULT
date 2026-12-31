import type {PulseShop} from './types'
import type {Input67} from './input67'
import type {Insight} from './types250'
import type {Saved68,Item68} from './input68'
import {values68,integer68,scope68,itemKey68,history68,type Disk68} from './settings68'
import {skuUnitPrice,formatDriverMoney as rub} from './money'
import {cap68,stock68} from './stock68'
import {opt68} from './opt68'
import {speed68} from './speed68'
import {route68} from './route68'
import {cash68} from './cash68'
import {verify68} from './verify68'

export type Proposal68=Insight & {pick?:Saved68}
import {adjust69} from './adjust69'
import {snapshot69 as fill69} from './snapshot69'
import {portfolio69} from './portfolio69'
import {cycle69} from './cycle69'
import {explain69} from './explain69'
export function capital68(shops:PulseShop[],inputs:Input67[],disk?:Disk68,changes=new Map<string,string>()){
  const [cash,reserve,due,days]=values68(disk,scope68(shops))
  const {limit,rows:money}=cash68(skuUnitPrice(cash),skuUnitPrice(reserve),skuUnitPrice(due))
  const deadline=integer68(days)
  const rows:Item68[]=inputs.map(r=>{
    const shop=shops.find(s=>s.id===r.store)!
    const [stock,transit,cycle,group]=values68(disk,itemKey68(shop,r.sku))
    const fill=fill69(shop,r.sku)
    return {...r,market:shop.market,group:group.trim()||null,days:fill.days??integer68(cycle),
      stock:fill.stock??integer68(stock),incoming:fill.incoming??integer68(transit)}
  })
  const holds:Proposal68[]=[]
  const candidates=rows.flatMap(r=>{
    const cap=cap68(r)
    const why=r.net===null||!r.cost?'Нет подтверждённого вклада или себестоимости.':r.net<=0n?'Вклад неположительный.':
      cap===null?'Укажите свободный остаток и количество в пути.':cap<=0?'Запас уже покрывает прошлый объём.':
      !r.days?'Укажите срок до выплаты.':!deadline?'Укажите, на сколько дней доступны деньги.':
      r.days>deadline?'Выплата позже доступного срока.':limit===null||limit<=0n?'Нет доступного лимита.':''
    if(!why&&cap!==null)return [{...r,cap}]
    holds.push({store:r.store,sku:r.sku,status:'hold',amount:null,title:'Не закупать сейчас',detail:why,
      action:'Проверьте данные товара и доступные деньги. Не используйте резерв.'})
    return []
  })
  const picks=limit!==null&&limit>0n&&candidates.length?opt68(candidates,limit):[]
  const plan:Proposal68[]=[]
  const info=(title:string,detail:string):Insight=>({status:'hold',amount:null,title,detail,action:'Проверьте исходные данные.'})
  if(picks===null)plan.push(info('Расчёт не завершён','Слишком много вариантов для точного сравнения. Сократите выборку.'))
  else if(limit!==null){
    const spend=picks.reduce((a,p)=>a+p.spend,0n)
    const gain=picks.reduce((a,p)=>a+p.gain,0n)
    for(const p of picks){
      const r=candidates.find(i=>i.store===p.store&&i.sku===p.sku)!
      plan.push({store:p.store,sku:p.sku,pick:{...p,cost:r.cost!,period:r.period},status:'model',amount:p.spend,
        title:'Закупить '+p.units+' шт.',detail:'На товар '+rub(p.spend)+' · расчётный вклад '+rub(p.gain,true)+' · до выплаты '+r.days+' дн.'+
          '\nВесь план: '+rub(spend)+' из '+rub(limit)+'. Свободно '+rub(limit-spend)+'. Суммарный вклад '+rub(gain,true)+'.',
        action:'Сверьте спрос и дату выплаты. Расчёт предполагает прежний вклад на единицу, без повторного вложения денег.'})
    }
    for(const r of candidates)if(!picks.some(p=>p.store===r.store&&p.sku===r.sku))
      plan.push({store:r.store,sku:r.sku,status:'check',amount:null,title:'Не вошёл в закупку',detail:'Остаток бюджета: '+rub(limit-spend)+'.',
        action:'Измените лимит или срок и сравните вклад всего плана.'})
  }
  plan.push(...holds)
  const saved=history68(shops,disk)
  const verified=verify68(rows,saved)
  const routes=route68(rows)
  const correction=adjust69(rows,saved)
  const simulations=cycle69(rows,picks??[])
  const investigation=explain69(rows,saved,changes)
  return {plan,extra:[
    {name:'Деньги и резерв',rows:money},
    {name:'Скорость возврата',rows:speed68(rows)},
    {name:'Запасы',rows:stock68(rows)},
    {name:'Где продавать',rows:routes.length?routes:[info('Нет сопоставимых товаров','Свяжите одинаковые товары в одной упаковке за один период.')]},
    {name:'Проверка плана',rows:verified.length?verified:[info('Нет пары для проверки','Сохраните закупку и загрузите следующий сопоставимый отчёт вместе с предыдущим.')]},
    {name:'Почему не сошёлся план',rows:investigation},
    {name:'Поправка по товару',rows:correction.rows},
    {name:'Повторные закупки',rows:simulations.length?simulations:[info('Нет плана для сравнения','Проверьте бюджет, остатки и сроки до выплаты.')]},
    {name:'Деньги по площадкам',rows:portfolio69(correction.adjusted,limit,deadline)}
  ]}
}
