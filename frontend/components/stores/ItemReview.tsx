import {api} from '@/lib/api'
import {useEffect,useState} from 'react'
import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {calc,explain,editKey,savedInput,type Audit,type Input,type SavedInput} from '@/lib/native-finance/itemMath'
import {OwnerSummary} from './OwnerSummary'

export type Memory={version:number;prices:SavedInput[];journal:Decision[];expenses?:Record<string,{values:string[];revision:string;complete:boolean}>}
export function initial(shop:PulseShop):Memory{
 return (shop as PulseShop&{memory?:Memory}).memory??{version:0,prices:[],journal:[]}
}
type Sync={memory:Memory;commit:(m:Memory)=>void}
export type Edits=Record<string,Input>
export function itemReview(shop:PulseShop,prices:Edits){
 const audit=(shop as PulseShop&{itemAudit?:Audit}).itemAudit
 const products=(audit?.items??[]).map(row=>{
   const key=editKey(shop.costScope,shop.id,shop.revision,row)
   const input=prices[key]??savedInput(initial(shop).prices,row,shop.revision)
   return {row,key,input,text:explain(row,input)}
 })
 return {products,notes:audit?.notes??[]}
}
export function ItemReview({shop,tab,prices,change,memory,commit}:Sync&{shop:PulseShop;tab:number;prices:Edits;change:(e:Edits)=>void}){
 const [status,note]=useState('')
 const [busy,lock]=useState(false)
 const {products,notes}=itemReview({...shop,...{memory}},prices)
 const owner=(shop as PulseShop&{itemAudit?:Audit}).itemAudit?.owner
 const savedCosts=owner&&memory.expenses?.[owner.period]
 const [draft,setDraft]=useState<string[]|null>(null)
 const [checked,check]=useState<boolean|null>(null)
 const costs=draft??savedCosts?.values??['','']
 const complete=checked??(savedCosts?.revision===shop.revision&&!!savedCosts?.complete)
 const amounts=products.map(({row,input})=>calc(row,input).contribution)
 const total=owner?.covered&&amounts.length&&!amounts.includes(null)?amounts.reduce<bigint>((s,n)=>s+n!,BigInt(0)):null
 async function save(){
   lock(true)
   try{
    const rows=products.filter(p=>prices[p.key]).map(({row,input})=>({sku:row.sku,price:input.price,unit:input.unit??'шт',pack:input.pack??'1',qty:row.qty===null?input.qty||null:null}))
    if(costs.some(Boolean)&&!costs.every(Boolean)){note('Заполните расходы и налоги. Если расходов нет, укажите 0.');return}
    const saved=await api.nativeFinancePreview.memory<Memory>(shop.id,{revision:shop.revision,version:memory.version,prices:rows,expenses:costs.every(Boolean)?costs:null,complete})
    commit(saved);note('Цены сохранены в аккаунте')
   }catch{note('Не сохранено. Проверьте цену, состав и версию отчёта.')}
   finally{lock(false)}
 }
 if(![0,2,5,7].includes(tab))return null
 return <div className="text-sm space-y-2">
   {owner&&<OwnerSummary period={owner.period} contribution={total} shared={BigInt(owner.shared)} costs={costs} complete={complete}
     issues={owner.gaps.length?['Сверьте: '+owner.gaps.join(', ')]:!owner.covered?['Не все строки XLSX связаны с товарами']:[]}/>}
   {owner&&tab===7&&products.length>0&&<div className="flex flex-wrap gap-3">
     {['Прочие расходы','Налоги'].map((label,i)=><label key={label}>{label}, ₽ <input className="border rounded bg-transparent w-24 px-2" inputMode="decimal" value={costs[i]} onChange={e=>{setDraft(costs.map((v,j)=>j===i?e.target.value:v));check(false);note('')}}/></label>)}
     <label><input type="checkbox" checked={complete} onChange={e=>check(e.target.checked)}/> Все товары и затраты за период учтены, расходы из XLSX не повторены</label>
   </div>}
   {notes.map(t=><p key={t}>{t}</p>)}
   {tab===7&&products.length>0&&<p>Цена за одну составляющую, ₽. Для штучного товара оставьте 1. Для комплекта одинаковых единиц укажите их число. Для разных — общую стоимость комплекта и 1. Цена действует только для этого SKU и периода. Количество — только для этой выгрузки.
     <button className="decision-tool" disabled={busy} onClick={save}>Сохранить цены магазина</button> {status}</p>}
   {products.map(({row,key,input,text})=><div key={key} className="border-t py-2">
     <b>{text}</b>
     {tab===7&&<div className="flex flex-wrap gap-3">
      <label>Единица <select aria-label={row.sku+' unit'} value={input.unit??'шт'} onChange={e=>change({...prices,[key]:{...input,unit:e.target.value}})}>{['шт','пара','комплект','упаковка'].map(u=><option key={u}>{u}</option>)}</select></label>
      {(['price','pack','qty'] as const).map(field=>field==='qty'&&row.qty!==null?null:
       <label key={field}>{{price:'Себестоимость единицы',pack:'В составе SKU',qty:'Выкуплено за период, без возвратов'}[field]} <input aria-label={row.sku+' '+field} className="border rounded bg-transparent w-24 px-2" autoComplete="off" inputMode="decimal" value={input[field]??(field==='pack'?'1':'')} onChange={e=>change({...prices,[key]:{...input,[field]:e.target.value}})}/></label>)}
     </div>}
     {tab===7&&memory.prices.some(p=>p.sku===row.sku)&&<details><summary>История цены · {row.sku}</summary>{memory.prices.filter(p=>p.sku===row.sku).map((p,i)=><p key={i}>{p.period} · {p.price} ₽ × {p.pack} ({p.unit})</p>)}</details>}
   </div>)}
 </div>
}

type Decision={key:string;period:string;title:string;amount:number;action:string;basis:string}
export function ExpenseJournal({shop,memory,commit}:Sync&{shop:PulseShop}){
 const scope='checks-v1:'+shop.costScope
 const [local,set]=useState<Decision[]>([])
 const saved=[...memory.journal,...local.filter(d=>!memory.journal.some(j=>j.key===d.key&&j.period===d.period))]
 const [busy,lock]=useState(false)
 const [error,warn]=useState(false)
 useEffect(()=>{
   try{
     const rows=JSON.parse(localStorage.getItem(scope)??'[]')
     if(!Array.isArray(rows)||!rows.every(r=>r&&Number.isSafeInteger(r.amount)&&['key','period','title','action','basis'].every(k=>typeof r[k]==='string')))throw Error()
     set(rows)
   }catch{warn(true)}
 },[scope])
 if(!shop.costScope)return null
 const choices=shop.lines.filter(l=>l.points.length&&l.after>l.before)
 if(!saved.length&&!choices.length&&!error)return null
 return <section className="text-sm my-3 space-y-2" aria-label="Журнал решений">
   <b>Журнал решений · аккаунт</b>
   {error&&<p>Проверьте версию данных и доступ к журналу.</p>}
   {choices.map(l=>{
     const action=l.key==='delivery'?'Сверить тариф и маршрут':'Сверить расход с выкупами'
     const period=shop.periods[1]
     if(saved.some(d=>d.key===l.key&&d.period===period))return null
     return <button className="decision-tool" key={l.key} disabled={busy} onClick={async()=>{
       lock(true)
       try{commit(await api.nativeFinancePreview.memory<Memory>(shop.id,{version:memory.version,revision:shop.revision,decision:l.key}));warn(false)}
       catch{warn(true)}finally{lock(false)}
     }}>{l.title} · принять задачу: {action}</button>
   })}
   {saved.map(d=>{
     const l=shop.lines.find(l=>l.key===d.key&&JSON.stringify(l.basis)===d.basis)
     const next=l?.points.find((_,i)=>l.points[i+1]?.period===d.period)
     const result=next&&next.before===d.amount?'Изменение расхода '+rub(BigInt(next.after-next.before),true):
       d.period===shop.periods[1]&&l?.after===d.amount?'Ждём следующий отчёт':'Нет сопоставимой базы'
     return <p key={d.key+d.period}>{d.period} · {d.title} · {d.action} · {result}</p>
   })}
   <p>Старые локальные записи доступны только на этом устройстве. Изменение расхода само по себе не доказывает эффект решения.</p>
 </section>
}
