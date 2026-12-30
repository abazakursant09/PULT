import {accuracy,journal,type Disk} from './journal241'
import type {Context,Insight,Entry} from './types250'
import type {Row236} from './types236'
import type {digest,Snapshot} from './home236'
import {pricing242} from './pricing242'
import {promotion243} from './promotion243'
import {supply245} from './supply245'
import {quality247} from './quality247'
import {capital248} from './capital248'
import {strategy249} from './strategy249'
import {formatDriverMoney as money} from './money'
import {campaignContribution,type CampaignProof} from './campaign-contribution'
import {sourceGuide} from './sourceGuide'
import {forecast257} from './forecast257'
import {attribution255} from './attribution255'
import {routes256} from './routes256'
import {archivedRows} from './bridge253'
import {review290} from './review290'
import {review320} from './review320'
import {owner470} from './owner470'
import {partial61} from './partial61'
import {limits500} from './owner500'
import {allocation258} from './allocation258'

type Summary=ReturnType<typeof digest>
const names={price:'Цена',freight:'Логистика',ads:'Реклама'}
export const levels={check:'Проверить',hold:'Нужны данные',model:'Сценарий',fact:'По отчётам'}
import {decisions62} from './decisions62'
import {distinct334,links334} from './links334'
export function prepare250(summary:Summary,values:Record<string,Row236[]>,snapshot:Snapshot|null,goal:bigint|null,disk?:Disk){
  const entries:Entry[]=[]
  const lines:Insight[]=[]
  const shops=summary.reports.map(r=>r.shop)
  const firstShop=new Map<string,Entry['shop']>()
  const repeated=new Set<string>()
  for(const shop of shops){
    if(firstShop.has(shop.id))repeated.add(shop.id)
    else firstShop.set(shop.id,shop)
  }
  const campaignRows=new Map<Entry['shop'],Entry[]>()
  for(const r of summary.reports){
    const shop=r.shop
    if(!r.reason&&!repeated.has(shop.id))lines.push(...archivedRows(shop))
    if(!r.scaled||r.needs.length||r.reason||repeated.has(shop.id)){
      const guide=sourceGuide(shop)
      lines.push({group:'Данные',store:shop.id,status:'hold',title:r.reason||r.needs[0]||'Проверьте идентификатор магазина.',detail:guide.checklist.join('; '),action:guide.path||'Сверьте данные до выбора сценария.',amount:null})
      continue
    }
    const basis=new Set(shop.profitBasis)
    const first=entries.length
    for(const row of values[shop.id]??[]){
      if(!row.ready||row.item.direct||!basis.has(row.item))continue
      try{
        const {entry,plans,proposals}=journal(shop,row,disk)
        entries.push(entry)
        const {points,outcomes}=entry
        const last=outcomes[outcomes.length-1]
        const negative=outcomes.filter(o=>o.actual<0n)
        for(const p of proposals.slice().reverse()){
          const chosen=plans.filter(x=>x.period===p.period).slice(-1)[0]
          const selected=chosen&&JSON.stringify(chosen)===JSON.stringify(p)
          if(!selected)lines.push({group:'Варианты',store:shop.id,sku:row.item.sku,title:names[p.kind]+' · '+money(BigInt(p.target)),detail:p.period+' · вариант не выбран для сверки.',action:'Архивный расчёт. Не прибавляйте к результату выбранного действия.',status:'model',amount:BigInt(p.gain)})
        }
        lines.push({group:'История',store:shop.id,sku:row.item.sku,title:'Периодов: '+points.length+' · решений: '+plans.length,
          status:last?(last.actual<0n?'check':'fact'):'hold',amount:last?.actual??null,
          detail:accuracy(outcomes)+(last?' '+last.period+' · '+names[last.kind]+': ожидали '+money(last.expected,true)+', вклад изменился на '+money(last.actual,true)+'.':''),
          action:negative.length?'Перед повтором проверьте, почему снизился вклад. Действия с отрицательным результатом: '+[...new Set(negative.map(o=>names[o.kind].toLowerCase()))].join(', ')+'. Причинная связь не доказана.':'Сопоставляйте только соседние периоды равной длины.'})
        for(const plan of plans.slice().reverse())lines.push({group:'Решения',store:shop.id,sku:row.item.sku,title:names[plan.kind]+' · '+money(BigInt(plan.target)),detail:plan.period+' · минимальный объём: '+(plan.threshold??'нет оценки'),status:'model',amount:BigInt(plan.gain),action:'Прирост при прежнем объёме. Проверяется последний выбор периода.'})
      }catch{lines.push({group:'Данные',status:'hold',title:row.item.sku,detail:'Не удалось проверить сохранённую историю.',action:'Сверьте периоды и данные в браузере.',amount:null})}
    }
    if(Array.isArray((shop as typeof shop&{campaignContribution?:CampaignProof[]}).campaignContribution))
      campaignRows.set(shop,entries.slice(first))
  }
  const ctx:Context={entries,shops,snapshot:summary.result.amount===snapshot?.net?snapshot:snapshot&&{...snapshot,net:null},goal}
  return {ctx,entries,shops,firstShop,campaignRows,lines}
}
export function board250(summary:Summary,values:Record<string,Row236[]>,snapshot:Snapshot|null,goal:bigint|null,disk?:Disk){
  const {ctx,entries,shops,firstShop,campaignRows,lines}=prepare250(summary,values,snapshot,goal,disk)
  const decisions=decisions62(ctx,disk)
  for(const row of links334(decisions))lines.push(row)
  const modules:[string,(c:Context)=>Insight[]][]=[['Цены',pricing242],['Реклама',promotion243],['Закупки',supply245],['Качество',quality247],['Капитал',capital248],['Стратегия',strategy249]]
  for(const shop of shops){
    const campaigns=(shop as typeof shop&{campaignContribution?:CampaignProof[]}).campaignContribution
    if(!Array.isArray(campaigns))continue
    const costs:Record<string,string>=Object.create(null)
    for(const e of campaignRows.get(shop)??[]){
      if(e.row.cost==null)continue
      const c=e.row.cost
      costs[e.row.item.sku]=String(c/100n)+'.'+String(c%100n).padStart(2,'0')
    }
    const current=campaigns.filter(c=>c.period===shop.periods[1])
    const ids=new Map<string,number>()
    for(const c of current)ids.set(c.id,(ids.get(c.id)??0)+1)
    for(const c of current){
      const result=c.id&&ids.get(c.id)===1?campaignContribution(c,costs):null
      lines.push({store:shop.id,group:'Реклама',title:'Кампания '+c.id,status:result?'fact':'hold',amount:result?.cents??null,
        detail:result?result.label+' по связанным выкупам после рекламы и себестоимости. '+c.refs.join('; '):'Нужны сверенные выкупы, расходы и себестоимость каждого SKU.',
        action:'Сверьте возвраты и привязку заказов. Это не оценка дополнительных продаж.'})
    }
  }
  modules.push(['Прогноз',forecast257],['Реклама',attribution255],['Склады',routes256],['Бюджет',allocation258])
  modules.push(['Разбор',review290])
  modules.push(['План',review320])
  modules.push(['Разбор',owner470])
  modules.push(['Разбор',c=>partial61(c).map(l=>({...l,group:'Разбор',title:'Изменение расходов · '+l.title}))])
  for(const [group,run] of modules){
    const result=run(ctx)
    for(const item of result)lines.push({...item,group:item.group||group})
  }
  lines.push(...limits500(ctx,lines))
  const names500=new Map<string,number>()
  for(const s of firstShop.values()){
    const name=marketName(s.market)+' · '+s.label
    names500.set(name,(names500.get(name)??0)+1)
  }
  const unique=distinct334(lines).map(l=>{
    const store=l.store===undefined?undefined:firstShop.get(l.store)
    const name=store?marketName(store.market)+' · '+store.label:l.store
    const label=store&&name&&names500.get(name)!>1?name+' · '+store.id:name
    return {...l,store:label}
  })
  return {lines:unique,entries}
}
export function marketName(m:string){return ({wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'} as Record<string,string>)[m]??m}
export function csv250(lines:Insight[]){
  const cell=(s:string)=>'"'+(/^[\s]*[=+@-]/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
  return '\uFEFF'+['Направление;Магазин;SKU;Статус;Вывод;Сумма, ₽;Основание;Действие',...distinct334(lines).map(l=>{
    const x=l.amount,abs=x==null?0n:x<0n?-x:x
    const n=x==null?'':(x<0n?'-':'')+String(abs/100n)+','+String(abs%100n).padStart(2,'0')
    return [...[l.group??'',l.store??'',l.sku??'',levels[l.status],l.title].map(cell),n,cell(l.detail),cell(l.action)].join(';')
  })].join('\r\n')
}
