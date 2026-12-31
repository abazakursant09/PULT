import {useEffect,useState} from 'react'
import {api} from '@/lib/api'
import type {PulseShop,ProfitSku} from '@/lib/native-finance/types'
import {skuUnitPrice as read,formatDriverMoney as rub} from '@/lib/native-finance/money'
import {orderBudget} from '@/lib/native-finance/reserve200'

const labels=['Цена закупки, ₽','В упаковке','Минимум единиц','Срок, дней','Отправка, ₽']
const natural=(x:string)=>/^[1-9]\d{0,5}$/.test(x)?Number(x):null
const identity=(s:ProfitSku)=>JSON.stringify([s.sku,s.unit])
const valid=(v:string[])=>v.length===5&&v.every(x=>typeof x==='string')&&read(v[0])!==null&&
  natural(v[1])&&natural(v[2])&&natural(v[3])&&read(v[4])!==null
type Profile={terms:Record<string,string[]>;expenses:Record<string,string[]>}

type Price={id:string;period:string;price:string}
type Account={version:number;revision?:string;terms:Profile['terms'];expenses:Record<string,(string|null)[]>;prices:Price[]}
export function SellerProfile({shop,items,expenses,change,prices,savePrices,restore,history}:{
  restore:(p:Price[])=>void;history:Price[]
  shop:PulseShop;items:ProfitSku[];expenses:string[];change:(v:string[])=>void
  prices:Record<number,string[]>;savePrices:()=>boolean
}){
  const [book,set]=useState<Profile>({terms:{},expenses:{}})
  const [message,note]=useState('')
  const [index,select]=useState(0)
  const [qty,request]=useState('')
  const [budget,limit]=useState('')
  const [reserve,setReserve]=useState('')
  const [version,revision]=useState(0)
  const [busy,lock]=useState(false)
  const [remote,remember]=useState<Price[]|null>(null)
  const item=items[index]??items[0]
  const key='supply-profile-v1:'+shop.costScope,period=shop.periods[1]
  useEffect(()=>{
    try{
      const data=localStorage.getItem(key)
      if(!data)return
      const p:Profile=JSON.parse(data)
      if(!p.terms||!p.expenses||Object.values(p.terms).some(v=>!Array.isArray(v)||!valid(v))||
        Object.values(p.expenses).some(v=>!Array.isArray(v)||v.length!==2||v.some(x=>typeof x!=='string'||(x&&read(x)===null))))throw Error()
      set(p);change(p.expenses[period]??['',''])
    }catch{note('Профиль недоступен. Проверьте данные заново.')}
  },[key,period,change])
  useEffect(()=>{if(shop.costScope)void sync(false)},[key,period])
  if(!shop.costScope)return null
  const id=identity(item)
  const terms=book.terms[id]??['','','','','']
  const q=natural(qty)
  const order=valid(terms)&&q?Math.ceil(Math.max(q,Number(terms[2]))/Number(terms[1]))*Number(terms[1]):0
  const charge=order?BigInt(order)*read(terms[0])!+read(terms[4])!:null
  const balance=orderBudget(budget,reserve)
  const funds=balance?.available??null
  const affordable=funds!==null&&charge!==null&&read(terms[0])!>BigInt(0)&&funds>=read(terms[4])!?
    (funds-read(terms[4])!)/read(terms[0])!/BigInt(terms[1])*BigInt(terms[1]):BigInt(0)
  async function sync(write:boolean){
    if(busy)return
    lock(true)
    try{
      let payload:Account|null=null
      if(write){
        const list=[...(remote??history)]
        for(const [i,s] of items.entries())for(const [j,date] of shop.periods.entries()){
          const price=prices[i]?.[j]?.trim()
          if(!s.pair[j].qty||!price)continue
          const last=[...list].reverse().find(p=>p.id===identity(s)&&p.period===date)
          if(!last||read(price)!==read(last.price))list.push({id:identity(s),period:date,price})
        }
        payload={version,revision:shop.revision,prices:list,terms:book.terms,expenses:Object.fromEntries(Object.entries({...book.expenses,[period]:expenses}).map(([k,v])=>[k,v.map(x=>x.trim()||null)]))}
      }
      const saved=await api.nativeFinancePreview.profile<Account>(shop.id,payload)
      if(!saved.version){note('В аккаунте ещё нет профиля.');return}
      revision(saved.version);remember(saved.prices)
      if(!write){
        const costs=Object.fromEntries(Object.entries(saved.expenses).map(([k,v])=>[k,v.map(x=>x??'')]))
        set({terms:saved.terms,expenses:costs});change(costs[period]??['','']);restore(saved.prices)
      }
      note((write?'Сохранено в аккаунте':'Загружено из аккаунта')+' · версия '+saved.version)
    }catch{note('Не удалось синхронизировать. Проверьте поля и версию. Если профиль менялся, загрузите его перед записью.')}
    finally{lock(false)}
  }
  function save(){
    if(Object.values(book.terms).some(v=>!valid(v))||expenses.some(x=>x&&read(x)===null)){
      note('Проверьте суммы, упаковку, минимум и срок. Количества и дни — целые положительные числа.');return
    }
    if(!savePrices()){note('Укажите себестоимость по всем периодам продаж для сохранения профиля.');return}
    try{
      localStorage.setItem(key,JSON.stringify({...book,expenses:{...book.expenses,[period]:expenses}}))
      note('Профиль сохранён в этом браузере.')
    }catch{note('Условия не сохранены. Проверьте доступ к памяти браузера.')}
  }
  return <details className="text-sm space-y-2 border-t pt-2" onInput={()=>note('')}>
    <summary className="cursor-pointer">Профиль магазина · себестоимость, расходы и поставщики</summary>
    <p>Исторические цены укажите в строках товаров ниже. Новая цена поставщика не меняет прошлые продажи. Сохранение на устройстве без шифрования.</p>
    <label>Товар для заказа <select className="bg-transparent border rounded" value={index} onChange={e=>{select(Number(e.target.value));request('')}}>
      {items.map((v,i)=><option className="text-black" key={identity(v)} value={i}>{v.sku} · {v.unit}</option>)}</select></label>
    <p>Себестоимость периода: {read(prices[index]?.[1]??'')===null?'не указана':rub(read(prices[index][1])!)}.</p>
    <div className="flex flex-wrap gap-3">{labels.map((title,i)=><label key={title}>{title} <input className="w-24 rounded border bg-transparent px-2" inputMode="decimal" autoComplete="off" value={terms[i]} onChange={e=>{
      const v=[...terms];v[i]=e.target.value
      const next={...book.terms,[id]:v};if(!v.some(Boolean))delete next[id]
      set({...book,terms:next})
    }}/></label>)}
    <label>Нужно единиц <input className="w-24 rounded border bg-transparent px-2" value={qty} onChange={e=>request(e.target.value)}/></label></div>
    {charge!==null&&<p>По условиям поставщика: {order} ед. · {rub(charge)} с отправкой · {terms[3]} дн. Это расчёт заявки, не рекомендация пополнить запас.</p>}
    {item.direct&&<div className="flex gap-3">{['Расходы периода','Налоги периода'].map((title,i)=><label key={title}>{title}, ₽ <input className="w-24 rounded border bg-transparent" value={expenses[i]} onChange={e=>{const a=[...expenses];a[i]=e.target.value;change(a)}}/></label>)}</div>}
    <p>Расходы и налоги — только за {period.replace('/',' — ')}. Условия используются для расчёта заявки, не заменяют подтверждённые условия общего плана.</p>
    <label>Свободно на заказ, ₽ <input className="w-28 rounded border bg-transparent" value={budget} onChange={e=>limit(e.target.value)}/></label>
    <label> Резерв, ₽ (необязательно) <input className="w-28 rounded border bg-transparent" inputMode="decimal" value={reserve} onChange={e=>setReserve(e.target.value)}/></label>
    <p>Укажите бюджет после обязательных платежей. Если резерв уже вычтен, оставьте поле резерва пустым.</p>
    {balance&&balance.missingReserve>BigInt(0)?<p>До резерва не хватает {rub(balance.missingReserve)}. На заказ доступно 0 ₽.</p>:
      balance?<p>Доступно на заказ с отправкой: {rub(balance.available)}.</p>:
      (budget.trim()||reserve.trim())?<p>Проверьте бюджет и резерв: суммы от нуля, до двух знаков после запятой.</p>:null}
    {charge!==null&&funds!==null&&balance?.missingReserve===BigInt(0)&&<p>{funds>=charge?'Останется '+rub(funds-charge)+' сверх резерва':
      'Не хватает '+rub(charge-funds)+'. '+(affordable>=BigInt(terms[2])?'В бюджет входит '+affordable+' ед. с отправкой.':'Минимальная партия не помещается.')}</p>}
    <div className="flex flex-wrap gap-4">
      <button className="underline" onClick={save}>Сохранить профиль и цены</button>
      <button className="underline" disabled={busy} onClick={()=>sync(true)}>Сохранить в аккаунте</button>
      <button className="underline" disabled={busy} onClick={()=>sync(false)}>Загрузить из аккаунта</button>
    </div>
    <p>Загрузка заменит введённые условия, расходы и цены данными магазина. Бюджет одной заявки не резервирует деньги.</p>
    <p role="status">{message}</p>
  </details>
}
