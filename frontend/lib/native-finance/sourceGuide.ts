import type {PulseShop} from './types'
import {formatDriverMoney as rub} from './money'

type PartialRow={parts?:{sales:string;returns:string};refs?:string[]}
export function sourceGuide(shop:PulseShop){
 const notes=shop.sourceNotes
 const source=shop.profitBasis?.length
 const dates=shop.periods.map(p=>p.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')).join(' и ')
 const required=({
   wildberries:'Недельные сводки и детализации WB: номер отчёта, артикул, количество, продажи, возвраты и расходы.',
   yandex:'Яндекс Маркет: «О платежах» и «По заказам» с номером заказа, SKU и реквизитами платежа; «По стоимости услуг» для расходов.',
   ozon:'Отчёты о начислениях Ozon с ID начисления, SKU, количеством и суммами продаж, возвратов и услуг.'
 } as Record<string,string>)[shop.market]
 const missing=source||(shop as PulseShop&{itemAudit?:{items:unknown[]}}).itemAudit?.items.length?[]:shop.partial?.rows.length?[
   shop.market==='yandex'?'Платежи сверены. Нужны выкупы и возвраты в штуках, расходы по SKU и закупочная цена. Передача в доставку не равна продаже.':
   'Для полного результата нужны подтверждённое количество выкупов, расходы по SKU и закупочная цена. Не распределяем общие расходы автоматически.',
   'Период данных по SKU: '+shop.partial.period
 ]:[notes?.missing,required,dates].filter((s):s is string=>!!s)
 const rows=(shop.partial?.rows??[]).map(r=>{
   const {parts,refs}=r as typeof r & PartialRow
   return [r.sku+' · '+r.realizationLabel+': '+r.realization,
     parts?.sales&&parts.returns?'Продажи: '+parts.sales+' · возвраты: '+parts.returns:'',
     ...(refs??[]),...r.missing].filter(Boolean).join(' · ')
 })
 const trends=shop.lines.map(l=>{
   if(!l.points.length)return l.title+' · периоды несопоставимы'
   const first=l.points[l.points.length-1]
   const delta=BigInt(l.after)-BigInt(first.before)
   return l.title+' · '+rub(BigInt(first.before))+' → '+rub(BigInt(l.after))+' ('+rub(delta,true)+') · сравнений подряд: '+l.points.length+(l.basis[0]==='matched'?' · первые '+l.basis[1]+' дн.':'')
 })
 const paths:Record<string,string>={
   wildberries:'Баланс → Финансовые отчёты → Еженедельные → номер отчёта → детализация XLSX',
   ozon:'Финансы → Экономика магазина → Скачать отчёт → По начислениям',
   yandex:'Финансы → Финансовые отчёты → выберите форму и календарный месяц'
 }
 const data=shop as PulseShop & {forms?:Record<string,string[]>;coverage?:string[]}
 const forms=data.forms??{}
 const checklist=shop.periods.map(p=>{
   const have=forms[p]??[]
   const want=({wildberries:['Сводка WB','Детализация WB'],ozon:['Начисления Ozon'],yandex:['Заказы ЯМ','Взаиморасчёты ЯМ','Стоимость услуг ЯМ']} as Record<string,string[]>)[shop.market]??[]
   const absent=want.filter(t=>!have.includes(t)).map(t=>t==='Взаиморасчёты ЯМ'?'О платежах':t)
   return p.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')+' · '+(have.join(', ')||'состав не определён')+
     (absent.length?' · проверьте наличие: '+absent.join(', '):' · формы найдены')
 })
 const effects=shop.lines.flatMap(l=>{
   const f=(l as typeof l & {followUp?:{change:number;baseline:number;previous:number}}).followUp
   if(!f||l.points.length<2||f.previous!==l.before||f.change!==l.after-l.before)return []
   return [l.title+' · ранее '+rub(BigInt(f.baseline))+' → '+rub(BigInt(f.previous))+' · теперь '+rub(BigInt(l.after))+
     ' · '+(f.change<0?'расход снизился на '+rub(BigInt(-f.change)):f.change>0?'рост продолжился на '+rub(BigInt(f.change)):'без изменений')+
     '. Влияние действий продавца не доказано.']
 })
 return {checklist,path:paths[shop.market],effects,coverage:data.coverage??[],missing,rows,trends,delivery:[...new Set([notes?.delivery,notes?.action].filter((s):s is string=>!!s))]}
}
