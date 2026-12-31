export type Month80={month:string;sales:number;stock:number;fees:number;returns:number;days:number;out:number;promoDays:number;promo:number;refs:string[]}
export type Line80={market:string;store:string;sku:string;barcode:string;pack:number;months:Month80[];refs:string[]}
export type Action80={id:string;kind:string;store:string;sku:string;warehouse:string;qty:number;cost:number;gain:number;units:number;source:string;refs:string[]}
export type Fact80={id:string;store:string;sku:string;kind:string;qty:number;gain:number;refs:string[]}
export type Run80={lines:Line80[];budget:number;available:number;actions:Action80[];facts:Fact80[];selected:Action80[]}
import type {Insight} from './types250'
import type {PulseShop} from './types'
import {matched80} from './match80'
import {merge80} from './history80'
import {choose80} from './mix80'
import {match80} from './match80'
import {history80} from './history80'
import {season80} from './season80'
import {move80} from './move80'
import {mix80} from './mix80'
import {actual80} from './actual80'

type Part=Omit<Run80,'selected'> & {market:string;cycle:string;issue?:string}
export function business80(shops:(PulseShop & {business80?:Part})[]){
  const sections=['Связь артикулов','История товара','Сезонность','Маршрут товара','План действий и денег','Проверка исполнения'].map(name=>({name,rows:[] as Insight[]}))
  const parts=shops.flatMap(s=>s.business80?[{id:s.id,p:s.business80}]:[])
  const stop=(detail:string,from=0)=>{
    for(const section of sections.slice(from))section.rows=[{title:'План требует сверки',status:'hold',detail,amount:null,action:'Проверьте исходные строки и версию плана для каждой площадки.'}]
    return sections
  }
  if(!parts.length)return sections
  const {budget,available,cycle}=parts[0].p
  if(parts.some(({p})=>p.issue||p.cycle!==cycle||p.available!==available||p.budget!==budget))
    return stop('Различаются версии плана, бюджет или значения за один месяц.')
  let lines:Line80[]
  try{
    lines=merge80(parts.flatMap(({id,p})=>p.lines.map(l=>({...l,store:id}))))
  }catch{return stop('Повторные строки не совпадают.')}
  const run:Run80={budget,available,lines,actions:[],facts:[],selected:[]}
  const blocks=[match80,history80,season80,move80,mix80,actual80]
  for(let i=0;i<3;i++)sections[i].rows=blocks[i](run)
  if(parts.length!==3||new Set(parts.map(a=>a.p.market)).size!==3)
    return stop('Нужны три площадки одного цикла.',3)
  const groups=matched80(lines)
  if(groups.length!==1||groups[0].length!==3||lines.length!==3)
    return stop('Для общего запаса нужна однозначная связь трёх SKU по штрихкоду и упаковке.',3)
  run.actions=parts.flatMap(({id,p})=>p.actions.map(a=>({...a,store:id})))
  run.facts=parts.flatMap(({id,p})=>p.facts.map(a=>({...a,store:id})))
  if(!run.actions.length||run.actions.length>16||new Set(run.actions.map(a=>a.id)).size!==run.actions.length)
    return stop('Проверьте уникальность действий и размер плана (до 16 вариантов).',3)
  run.selected=choose80(run)
  for(let i=3;i<6;i++)sections[i].rows=blocks[i](run)
  return sections
}
