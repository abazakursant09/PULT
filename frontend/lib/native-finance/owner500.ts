import type {Context,Insight} from './types250'
import {price471} from './price471'
import {ads476} from './ads476'
import {buy479} from './buy479'
import {queue481} from './queue481'
import {route486} from './route486'

export function limits500(ctx:Context,review:Insight[]):Insight[]{
  const key=(store?:string,sku?:string)=>JSON.stringify([store,sku])
  const verified=new Set(review.filter(l=>l.title.startsWith('Экономика товара · ')&&l.status==='fact')
    .map(l=>key(l.store,l.sku)))
  const entries=ctx.entries.filter(e=>verified.has(key(e.shop.id,e.row.item.sku)))
  const scoped={...ctx,entries}
  const topic=(name:string,rows:Insight[])=>rows.map(r=>({...r,group:'План',title:name+' · '+r.title}))
  return [
    ...topic('Порог цены',price471(scoped)),
    ...topic('Предел рекламы',ads476(scoped)),
    ...topic('Лимит закупки',buy479(scoped)),
  ]
}
export function tasks500(lines:Insight[]){
  const source=lines.filter(l=>!l.title.startsWith('Черновики · '))
  return {checks:queue481(source),steps:route486(source)}
}
