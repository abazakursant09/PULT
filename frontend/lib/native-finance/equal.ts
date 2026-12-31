import type {PulseShop} from './types'
import {review,type Result} from './director'
import {formatDriverMoney as rub,roundDriverDivision as round} from './money'

const b=BigInt,z=b(0)
export const market=(s:PulseShop)=>({wildberries:'WB',ozon:'Ozon',yandex:'ЯМ'}[s.market]??s.label)
type Section={name:string;lines:string[]}
export function economics(shop:PulseShop,rows:Result[],names:Record<string,string>){
 const sections:Section[]=[]
 const add=(name:string,lines:string[])=>{if(lines.length)sections.push({name,lines})}
 const actions:{id:string;title:string;amount:bigint;label:string}[]=[]
 const groups=new Map<string,bigint>()
 const parts=new Map<string,bigint>()
 const gaps:string[]=[],pressure:string[]=[],volume:string[]=[],risks:string[]=[]
 const complete=rows.length>0&&rows.length===shop.profitBasis?.length&&rows.every((r,i)=>r.ready&&r.item===shop.profitBasis?.[i])
 if(!complete){
   const lines=shop.lines.filter(l=>l.points.length&&l.before>=0&&l.after>=0)
   add('Изменение расходов',lines.map(l=>l.title+' · '+rub(b(l.after)-b(l.before),true)))
   for(const l of lines)if(l.after>l.before)actions.push({id:l.key,title:l.title,amount:b(l.after)-b(l.before),label:l.key==='delivery'?'Сравнить число доставок, возвратов и тарифы':'Сверить расходы с выкупами после возвратов'})
   return {sections,actions,complete}
 }
 let before=z,after=z
 for(const r of rows){
   const {sku,unit}=r.item,[x,y]=r.item.pair
   before+=r.before;after+=r.after
   const group=Object.hasOwn(names,sku)?names[sku]:''
   if(group)groups.set(group,(groups.get(group)??z)+r.after-r.before)
   for(const [key,n] of Object.entries(r.factors))parts.set(key,(parts.get(key)??z)+n)
   const check=review(r)!
   const decline=r.before-r.after
   let gap:bigint|null=null
   if(x.qty>0&&y.qty>0&&![x,y].some(t=>t.refunds||t.current||t.previous)){
     const expected=round(r.before*b(y.qty),b(x.qty))
     gap=expected-r.after
     gaps.push(sku+' · при прежнем вкладе на единицу '+rub(expected)+' · факт '+rub(r.after)+' · '+(gap>z?'недобор '+rub(gap):'сверх базы '+rub(-gap)))
     const count=round(b(x.delivery)*b(y.qty-x.qty),b(x.qty))
     volume.push(sku+' · объём '+rub(count,true)+' · расход на единицу '+rub(b(y.delivery)-b(x.delivery)-count,true))
   }else gaps.push(sku+' · нет сопоставимой базы без возвратов')
   if(x.sales>0&&y.sales>0){
     const delta=b(y.delivery)-round(b(x.delivery)*b(y.sales),b(x.sales))
     pressure.push(sku+' · доставка к прежней доле продаж '+rub(delta,true))
   }
   if(r.after<z)risks.push(sku+' · '+rub(r.after)+' · '+(check.stop?'не повторять закупку до сверки':'проверить расходы и цену'))
   const amount=[-r.after,decline,gap??z,check.best?.gain??z].reduce((a,c)=>a>c?a:c)
   if(amount>z)actions.push({id:JSON.stringify([sku,unit]),title:sku,amount,
     label:(r.after<z&&amount===-r.after?'Убыток':amount===decline?'Снижение вклада':gap===amount?'Недобор на текущем объёме':'Ориентир')+' · '+
       (check.stop?'Остановить повтор и сверить экономику':check.best?.title??(check.driver?'Сверить: '+check.driver[0]:'Проверить цену и себестоимость'))})
 }
 const delta=after-before
 if([...parts.values()].reduce((s,n)=>s+n,z)!==delta)return {sections:[],actions:[],complete:false}
 add('Изменение вклада',[rub(before)+' → '+rub(after)+' · '+rub(delta,true)+' до налогов и общих расходов'])
 add('Причины изменения',[...parts].filter(([,n])=>n!==z).sort((a,c)=>a[1]<c[1]?-1:1).map(([k,n])=>k+' · '+rub(n,true)))
 add('Доставка по числу проданных единиц',volume)
 add('Нагрузка на продажи',pressure)
 add('Вклад при текущем количестве',gaps)
 add('Риск повторной закупки',risks)
 add('Изменение по группам',[...groups].map(([k,n])=>k+' · '+rub(n,true)))
 return {sections,actions,complete}
}
export function common(shops:PulseShop[],values:Record<string,Result[]>,names:Record<string,Record<string,string>>){
 const byStore=shops.map(s=>({shop:s,...economics(s,values[s.id]??[],names[s.id]??{})}))
 const tasks=byStore.flatMap(v=>v.actions.map(a=>({...a,shop:v.shop}))).sort((a,c)=>a.amount===c.amount?a.title.localeCompare(c.title,'ru'):a.amount>c.amount?-1:1)
 const links=new Map<string,{shop:PulseShop;value:bigint;qty:number;sku:string}[]>()
 for(const {shop,complete} of byStore)if(complete)for(const r of values[shop.id]){
   const code=r.item.assortment?.supplierSku
   const p=r.item.pair[1]
   if(!code?.trim()||!p.qty||p.current||p.previous||p.refunds||r.item.direct)continue
   const key=JSON.stringify([code,r.item.unit,shop.periods[1]])
   links.set(key,[...links.get(key)??[],{shop,value:r.after,qty:p.qty,sku:r.item.sku}])
 }
 const compare=[...links].flatMap(([k,g])=>{
   if(g.length<2||new Set(g.map(v=>v.shop.market)).size!==g.length)return []
   const [code,unit,period]=JSON.parse(k)
   return [code+' · '+unit+' · '+period+' · '+g.map(v=>market(v.shop)+' '+rub(round(v.value,b(v.qty)))).join(' / ')]
 })
 return {byStore,tasks,compare}
}
