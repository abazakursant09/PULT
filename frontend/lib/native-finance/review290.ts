import type {Context,Insight} from './types250'
import {finance266} from './finance266'
import {cost264} from './cost264'
import {ads265} from './ads265'
import {delivery282} from './delivery282'
import {risk268} from './risk268'
import {intake261} from './intake261'
import {source350} from './source350'
import {merge336} from './merge336'
import {margin341} from './margin341'
import {change346} from './change346'
import {reconcile397} from './reconcile397'
import {waterfall401} from './waterfall401'
import {drivers406} from './drivers406'

export function review290(ctx:Context):Insight[]{
  const stages:[string,(ctx:Context)=>Insight[]][]=[
    ['Причины снижения',waterfall401],['Рост затрат',drivers406],['Контроль источников',reconcile397],
    ['Источники',intake261],['Вклад',finance266],['Закупочная цена',cost264],
    ['Продвижение',ads265],['Доставка',delivery282],['Устойчивость',risk268],
    ['Из отчёта',source350],['Сверка файлов',merge336],['На единицу',margin341],['Динамика',change346],
  ]
  return ctx.shops.filter(shop=>ctx.shops.filter(s=>s.id===shop.id).length===1).flatMap(shop=>stages.flatMap(([topic,run])=>run({
    ...ctx,shops:[shop],entries:ctx.entries.filter(e=>e.shop===shop)
  }).slice().sort((a,b)=>Number(a.status==='hold')-Number(b.status==='hold')||Number(a.amount===null)-Number(b.amount===null)).map(line=>({
    ...line,group:'Разбор',title:topic+' · '+line.title
  }))))
}
