import type {PulseShop} from './types'
import type {Row236} from './types236'
import type {Choice} from './types239'
import type {Saved,Scenario} from './types240'
import {model} from './model240'
import {scenarios} from './scenarios240'
import {choose} from './choose240'
import {demand} from './demand240'

export function guard(shop:PulseShop,row:Row236,options:Choice[]){
  const list:Scenario[]=[]
  for(const o of options){
    const m=model(row,o)
    const s=m&&scenarios(m)
    if(s)list.push(s)
  }
  return {list,preferred:choose(list),trend:demand(shop,row)}
}

export function key240(shop:PulseShop,row:Row236){
  return shop.costScope?'seller-risk-240:'+JSON.stringify([shop.costScope,shop.market,shop.id,row.item.sku,row.item.unit]):null
}
export function save240(shop:PulseShop,row:Row236,s:Scenario):Saved{
  if(!shop.costScope||!shop.periods[1]||s.model.after!==row.after||s.base<=0n)throw Error('Проверьте магазин и данные товара.')
  return {scope:shop.costScope,store:shop.id,market:shop.market,sku:row.item.sku,unit:row.item.unit,
    period:shop.periods[1],basis:JSON.stringify(row.item.pair[1]),after:String(row.after),
    kind:s.model.kind,target:String(s.model.target),gain:String(s.base),threshold:s.threshold}
}
export function load240(raw:string|null):Saved|null{
  if(!raw)return null
  const s=JSON.parse(raw)
  if(!s||!['price','ads','freight'].includes(s.kind)||
    ![s.scope,s.store,s.market,s.sku,s.unit,s.period,s.basis].every(v=>typeof v==='string'&&v.trim())||
    ![s.after,s.target,s.gain].every(v=>typeof v==='string'&&/^-?\d{1,40}$/.test(v))||
    BigInt(s.target)<0n||BigInt(s.gain)<=0n||
    !(s.threshold===null||Number.isSafeInteger(s.threshold)&&s.threshold>0))
    throw Error('Не удалось проверить сохранённый вариант.')
  return s
}
