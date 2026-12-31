import {useMemo,useState} from 'react'
import {api} from '@/lib/api'
import {ReportChecks} from './ReportChecks'
import {common,market} from '@/lib/native-finance/equal'
import {sourceGuide} from '@/lib/native-finance/sourceGuide'
import {ItemReview,ExpenseJournal,initial,type Memory,type Edits} from './ItemReview'
import type {Result} from '@/lib/native-finance/director'
import {inspect,catalog} from '@/lib/native-finance/reference388/report'
import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney as rub,skuUnitPrice} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Section={name:string;lines:string[]}
const slots=[
 ['Начисления за сопоставимые дни','Влияние пересчёта услуг'],
 ['Нагрузка на продажи','Доставка по направлениям'],
 ['Что изменило реализацию','Недобор при текущем количестве'],
 ['Зависимость от лидеров','Сценарии начислений, не прибыли'],
 ['Что проверить без повторов'],
 ['Сверка начислений'],
 ['Товарные группы · гипотезы','Динамика и восстановление'],
 ['Товары и продажи']
]
export function useDeep(shops:PulseShop[],values:Record<string,Result[]>){
 const [prices,setPrices]=useState<Edits>({})
 const [groups,save]=useState<Record<string,Record<string,string>>>(()=>Object.fromEntries(shops.map(s=>[s.id,s.productGroups?.names??{}])))
 const board=useMemo(()=>common(shops,values,groups),[shops,values,groups])
 const reports=useMemo(()=>shops.flatMap(shop=>{
   if(shop.market!=='ozon'||!shop.analysisPair)return []
   const key=JSON.stringify([shop.id,shop.revision,shop.costScope])
   try{
     const sections=inspect(shop.analysisPair,groups[shop.id]??{}) as Section[]
     const items=catalog(shop.analysisPair) as {id:string;qty:number;returned:boolean;net:number}[]
     return [{key,shop,sections,items}]
   }catch{return [{key,shop,sections:[],items:[]}]}
 }),[shops,groups])
 const [states,setStates]=useState<Record<string,Memory>>({})
 return {reports,groups,save,board,prices,setPrices,states,setStates}
}
export type Deep=ReturnType<typeof useDeep>
export function Shared({deep,tab}:{deep:Deep;tab:number}){
 const {compare,tasks}=deep.board
 if(tab===4&&tasks.length)return <section aria-label="Общая очередь" className={styles.contour+' mb-3 text-sm'}>
   <h2 className="text-xl font-semibold">Что проверить сначала</h2>
   <p className={styles.caption}>Общая очередь по магазинам. Один приоритет на товар. Не складывайте суммы с разбором отдельных магазинов.</p>
   {tasks.slice(0,5).map((t,i)=><p key={i} className="py-2 border-t"><b>{i+1}. {market(t.shop)} · {t.title} · {rub(t.amount)}</b>　{t.label}</p>)}
 </section>
 if(tab===2)return <section aria-label="Общие товары" className={styles.contour+' mb-3 text-sm'}>
  <h2 className="text-xl font-semibold">Вклад на единицу по площадкам</h2>
  {compare.length?compare.map((x,i)=><p key={i}>{x}</p>):<p>Нужны одинаковые код поставщика, единица и период, сверенные цены и продажи без возвратов.</p>}
 </section>
 return null
}
export function StoreEconomy({shop,deep,tab}:{shop:PulseShop;deep:Deep;tab:number}){
 const scope=JSON.stringify([shop.costScope,shop.id,shop.revision])
 const saved=deep.states[scope]
 const sync={memory:saved&&saved.version>initial(shop).version?saved:initial(shop),commit:(m:Memory)=>deep.setStates(old=>({...old,[scope]:m}))}
 const [version,setVersion]=useState(shop.productGroups?.version??0)
 const [draft,edit]=useState<Record<string,string>>(deep.groups[shop.id]??{})
 const [busy,lock]=useState(false)
 const [status,note]=useState('')
 const [needle,filter]=useState('')
 const view=deep.board.byStore.find(v=>v.shop===shop)
 const guide=sourceGuide(shop)
 const hints=tab===0?guide.trends:tab===1?guide.delivery:tab===2?guide.rows:tab===4&&!view?.complete?view?.actions.map(a=>a.title+' · '+rub(a.amount)+' · '+a.label):[]
 const codes=Array.from(new Set([...(shop.profitBasis??[]).map(r=>r.sku),...deep.reports.filter(r=>r.shop===shop).flatMap(r=>r.items.map(i=>i.id))]))
 const selected=view?.sections.filter(s=>[['Изменение вклада'],['Нагрузка на продажи','Доставка по числу проданных единиц'],['Причины изменения','Вклад при текущем количестве'],['Риск повторной закупки'],[],['Изменение расходов'],['Изменение по группам'],[]][tab].includes(s.name))??[]
 async function persist(){
   lock(true)
   try{
    const saved=await api.nativeFinancePreview.groups(shop.id,{version,names:draft})
    setVersion(saved.version);edit(saved.names);deep.save(old=>({...old,[shop.id]:saved.names}));note('Группы сохранены')
   }catch{note('Не сохранено. Проверьте подключение и обновите версию групп.')}
   finally{lock(false)}
 }
 return <div className="text-sm space-y-2">
   {[0,5].includes(tab)&&<details open={tab===5} className="pt-2">
     <summary className="cursor-pointer">Комплект XLSX и где скачать отчёты</summary>
     {guide.checklist.map(l=><p key={l}>{l}</p>)}<p>{guide.path}</p>
   </details>}
   {[0,2,5].includes(tab)&&guide.coverage.map((l,i)=><p key={i}>{l}</p>)}
   <ReportChecks key={scope+'-'+tab} shop={shop} tab={tab}/>
   <ItemReview key={scope} {...sync} shop={shop} tab={tab} prices={deep.prices} change={deep.setPrices}/>
   {tab===4&&<ExpenseJournal {...sync} key={shop.costScope} shop={shop}/>}
   {tab===4&&guide.effects.length>0&&<div><b>После прошлой проверки</b>{guide.effects.map(l=><p key={l}>{l}</p>)}</div>}
   {!!hints?.length&&<div className="pt-2"><b>{['История по XLSX','Что подтверждено по доставке','По строкам XLSX · не прибыль','','Проверить по отчётам'][tab]}</b>
     {hints.map((s,i)=><p key={i}>{s}</p>)}</div>}
   {!!guide.missing.length&&[2,3,6,7].includes(tab)&&<div className="pt-2"><b>Для расчёта по товарам</b>
     {guide.missing.map((s,i)=><p key={i}>{s}</p>)}
     <a className="underline" href={'/dashboard/stores/'+encodeURIComponent(shop.id)+'/import'}>Добавить XLSX →</a></div>}
   {selected.map(s=><details key={s.name} open={tab!==0}><summary>{s.name}</summary>{s.lines.map((l,i)=><p key={i}>{l}</p>)}</details>)}
   {tab===6&&codes.length>0&&<div className="space-y-2">
    <p>Один SKU входит в одну группу магазина. «Применить» покажет результат без сохранения. Чтобы снять назначение, очистите название и сохраните группы.</p>
    {codes.length>100&&<label>Поиск по SKU · первые 100 совпадений <input value={needle} onChange={e=>filter(e.target.value)}/></label>}
    {codes.filter(c=>c.includes(needle)).slice(0,100).map(c=><label key={c} className="block">{c} <input disabled={busy} className="border rounded bg-transparent" aria-label={'Группа '+c} maxLength={70} value={Object.hasOwn(draft,c)?draft[c]:''} onChange={e=>{edit({...draft,[c]:e.target.value});note('Изменения не сохранены')}}/></label>)}
    <button className="decision-tool" disabled={busy} onClick={()=>deep.save(old=>({...old,[shop.id]:draft}))}>Применить группы</button>
    <button className="decision-tool" disabled={busy} onClick={persist}>Сохранить группы</button> <span role="status">{status}</span>
   </div>}
 </div>
}
export function DeepPanel({deep,report,tab}:{deep:Deep;report:Deep['reports'][number];tab:number}){
 const {items,sections}=report
 const [price,setPrice]=useState<Record<string,string>>({})
 const [query,filter]=useState('')
 const selected=sections.filter(s=>slots[tab].includes(s.name))
 const limit=tab===0?1:3
 const chosen=items.filter(t=>t.id.includes(query.trim()))
 if(!sections.length)return tab===5?<p>Для отдельной сверки начислений Ozon проверьте количество продаж и отмены за сопоставимые дни.</p>:null
 return <div data-deep={tab} className="space-y-2 text-sm my-3">
   {selected.map(s=><div key={s.name}>
     <b>{s.name}</b>
     {s.lines.slice(0,limit).map((text,i)=><p key={i}>{text}</p>)}
     {s.lines.length>limit&&<details><summary>Ещё {s.lines.length-limit}</summary>{s.lines.slice(limit).map((text,i)=><p key={i}>{text}</p>)}</details>}
   </div>)}
   {!selected.length&&<p>Нет подтверждённых отклонений по начислениям.</p>}
   {tab===4&&<p className={styles.caption}>Это изменение начислений, не прибыль. Не прибавляйте его к эффекту действий по себестоимости.</p>}
   {tab===7&&<>
     <label>Поиск по SKU <input type="search" className="border rounded bg-transparent" value={query} onChange={e=>filter(e.target.value)}/></label>
     <p className={styles.caption}>Пробная цена за единицу не меняет сохранённую себестоимость и не печатается.</p>
     {chosen.slice(0,100).map(t=>{
       const value=skuUnitPrice(price[t.id]??'')
       return <div key={t.id} className="flex flex-wrap gap-3"><b>{t.id}</b>
         <><input className="border rounded bg-transparent" aria-label={'Пробная цена '+t.id} value={price[t.id]??''} onChange={e=>setPrice({...price,[t.id]:e.target.value})}/>
         {t.returned?'Сверить возвраты':value===null?'Нужна цена':'После закупки: '+rub(BigInt(t.net)-value*BigInt(t.qty))}</>
       </div>
     })}
     {chosen.length>100&&<p>Первые 100 совпадений. Уточните SKU.</p>}
   </>}
 </div>
}
