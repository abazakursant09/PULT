import type {Context,Insight} from './types250'
import {cash291} from './cash291'
import {range296} from './range296'
import {price301} from './price301'
import {returns306} from './returns306'
import {learn311} from './learn311'
import {trust316} from './trust316'
import {verify356} from './verify356'
import {action411} from './action411'
import {bounds416} from './bounds416'
import {outcome421} from './outcome421'
import {persist426} from './persist426'

export function review320(ctx:Context):Insight[]{
  const collect=(topic:string,rows:Insight[])=>rows.map(line=>({
    ...line,group:'План',title:topic+' · '+line.title
  }))
  const trust=collect('Основания',trust316(ctx))
  const ids=new Set(ctx.shops.map(s=>s.id))
  if(ids.size!==ctx.shops.length)return trust
  const stores=ctx.shops.flatMap(shop=>{
    const entries=ctx.entries.filter(e=>e.shop===shop)
    if(!entries.length)return []
    const scope:Context={entries,shops:[shop],goal:null,snapshot:null}
    return [...collect('Результат действий',outcome421(scope)),...collect('Устойчивость результата',persist426(scope)),
      ...collect('Сценарий экономии',action411(scope)),...collect('Диапазон эффекта',bounds416(scope)),
      ...collect('Ассортимент',range296(scope)),...collect('Цена',price301(scope)),...collect('Риск цены',verify356(scope)),
      ...collect('Возвраты',returns306(scope)),...collect('Прогнозы',learn311(scope))]
      .map(l=>({...l,store:shop.id}))
  })
  const same=ctx.shops.length>0&&ctx.shops.every(s=>s.periods.length===2&&s.periods.every((p,i)=>p===ctx.shops[0].periods[i]))
  const budget=same?cash291(ctx):[{
    title:'Разные периоды магазинов',status:'hold' as const,amount:null,
    detail:ctx.shops.map(s=>s.label+': '+s.periods.join(' → ')).join('; '),
    action:'Выберите одни и те же даты. До этого сравнивайте результаты внутри магазина.'
  }]
  return [...stores,...collect('Деньги',budget),...trust]
}
