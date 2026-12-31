import React,{useState} from 'react'
import {Statement,type Comparison} from '../components/stores/AccrualStatement'
import {createRoot} from 'react-dom/client'
import {OwnerReport} from '../components/stores/NativeFinancePreview'
import {skuBasisRows} from '../lib/native-finance/sku-basis'
import {formatDriverMoney,skuMoneyCents} from '../lib/native-finance/money'
import type {NativeFinancePreview} from '../lib/native-finance/types'

type Entry={label:string;before:string;after:string}
type Revision={stamp:string;period:string;values:Entry[];same:boolean}
type Result={comparison?:Comparison;view?:NativeFinancePreview;error?:string;review?:NativeFinancePreview['documentReview'];history?:Revision[];revision?:string;summary?:Entry[]}
declare global{interface Window{readDesk:(args:object)=>Promise<Result>}}
const hints={
 wildberries:'Сводка и детализация реализации WB за каждую неделю.',
 ozon:'Месячный и позаказный отчёты о реализации, отчёт по начислениям за те же месяцы.',
 yandex:'Отчёты «По заказам», «По платежам» и «По стоимости услуг» за выбранные периоды.'
}
const names={wildberries:'Wildberries',ozon:'Ozon',yandex:'Яндекс Маркет'}
type Market=keyof typeof names
function encode(file:File):Promise<string>{
 return new Promise((ok,fail)=>{
  const reader=new FileReader()
  reader.onload=()=>ok(String(reader.result).split(',')[1])
  reader.onerror=()=>fail(reader.error)
  reader.readAsDataURL(file)
 })
}
function Journal({data}:{data:Result}){
 const [rows,setRows]=useState(data.history||[])
 const [status,setStatus]=useState('')
 const period=data.view!.intake!.periods.slice().sort().join(',')
 const last=rows.find(r=>r.period===period)
 const identical=!!last && JSON.stringify(last.values)===JSON.stringify(data.summary)
 async function save(){
  setStatus('Сохраняю…')
  try{
   const r=await window.readDesk({op:'save',revision:data.revision})
   if(r.history)setRows(r.history)
   setStatus(r.error||'Сводка сохранена на этом компьютере.')
  }catch{setStatus('Сохранить не удалось.')}
 }
 if(!data.summary?.length)return null
 return <section className="l-owner no-print">
  <h3 className="l-serif">История доставки</h3>
  <p>{!last?'За эти периоды пока нет сохранённой сводки.':last.same?'Этот комплект уже сохранён. Повтор не меняет результат.':identical?'Файлы отличаются. Суммы доставки совпадают с сохранённой версией.':'Новая версия за те же даты. Изменение отчёта не означает экономию.'}</p>
  {last&&!identical&&data.summary.map(row=>{
   const old=last.values.filter(v=>v.label===row.label)
   const a=old.length===1?skuMoneyCents(old[0].after):null,b=skuMoneyCents(row.after)
   return <p key={row.label}>{row.label} · последний период: {a===null||b===null?'нет сопоставимой суммы':formatDriverMoney(b-a,true)}</p>
  })}
  <p className="l-dim">До 30 сводок на магазин в профиле Windows: даты, суммы доставки и отпечатки. Без исходных файлов и себестоимости. Не сохраняйте на общем компьютере.</p>
  <button type="button" className="l-btn" disabled={identical||status==='Сохраняю…'} onClick={save}>Сохранить сводку</button>
  <span role="status"> {status}</span>
  {!!rows.length&&<details><summary>Сохранённые версии ({rows.length})</summary>
   {rows.map((r,i)=><div key={i}><p>{r.stamp.replace('T',' ')} · {r.period.replaceAll(',',' и ')}</p>
   {r.values.map((v,j)=><p key={j}>{v.label}: {v.before} → {v.after}</p>)}</div>)}
  </details>}
 </section>
}

function Desk(){
 const [local,setLocal]=useState(false)
 const [market,setMarket]=useState<Market>('wildberries'),[store,setStore]=useState('')
 const [files,setFiles]=useState<File[]>([]),[busy,setBusy]=useState(false)
 const [dates,setDates]=useState(['','','','']),[compare,setCompare]=useState(false)
 const [data,setData]=useState<Result>({})
 const [generation,setGeneration]=useState(0)
 function reset(){
  setData({})
  setGeneration(n=>n+1)
 }
 function clear(){
  reset();setLocal(false);setFiles([]);setDates(['','','','']);setStore('');setCompare(false)
  void window.readDesk({op:'clear'})
 }
 async function calculate(e:React.FormEvent){
  e.preventDefault();reset();setBusy(true)
  try{
   if(!files.length||files.length>12||files.some(f=>!f.size||f.size>10485760||!f.name.toLowerCase().endsWith('.xlsx'))||files.reduce((s,f)=>s+f.size,0)>20971520){
    setData({error:'Выберите 1–12 XLSX: до 10 МБ на файл, до 20 МБ всего.'});return
   }
   const periods=dates.slice(0,2).join('/')+(compare?','+dates.slice(2).join('/'):'')
   const result=await window.readDesk({op:local?'localComparison':'calculate',market,store:store.trim(),periods,books:await Promise.all(files.map(encode))})
   setData(result)
   if(result.comparison)requestAnimationFrame(()=>document.querySelector('#statement')?.scrollIntoView())
  }catch{setData({error:'Файлы недоступны. Выберите комплект ещё раз.'})}
  finally{setBusy(false)}
 }
 const review=data.view?.documentReview||data.review
 return <main className="ledger l-page" id="desk">
  <header><div className="l-caps">Бизнес-пульт　/　Локальный кабинет</div>
  <h1 className="l-serif l-h1">{names[market]} · Сверка отчётов</h1>
  {data.view&&<p>Магазин {store} · {data.view.intake?.files} XLSX · {data.view.intake?.periods.join(' и ')}</p>}</header>
  {data.view&&<nav className="no-print jump">
   <button className="l-btn" onClick={()=>document.querySelector('[data-owner="decision"]')?.scrollIntoView()}>К результату</button>
   {skuBasisRows(data.view.skuBasis).length>0&&<button className="l-btn" onClick={()=>document.querySelector('#costs')?.scrollIntoView()}>Себестоимость и закупка</button>}
   {!!data.summary?.length&&<button className="l-btn" onClick={()=>document.querySelector('#changes')?.scrollIntoView()}>История</button>}
  </nav>}
  <form onSubmit={calculate} className="no-print" autoComplete="off">
   <fieldset disabled={busy}>
    <nav>{(Object.keys(names) as Market[]).map(m=><button className="l-btn" key={m} type="button" aria-pressed={m===market}
     onClick={()=>{if(m!==market){clear();setMarket(m)}}}>{names[m]}</button>)}</nav>
    <p>{local?'Два отчёта по начислениям. Даты берём из шапок XLSX.':hints[market]} Файлы останутся на компьютере.</p>
    {market==='ozon'&&<button type="button" className="l-btn" aria-pressed={local} onClick={()=>{reset();setLocal(!local)}}>{local?'Один магазин подтверждён · вернуться к сверке по ID':'Подтверждаю один магазин · сравнить начисления без ID только в этом окне'}</button>}
    {!local&&<>
    <div className="fields"><label>ID магазина<input required value={store} onChange={e=>{reset();setStore(e.target.value)}}/></label>
     {dates.slice(0,compare?4:2).map((d,i)=><label key={i}>{['Начало периода','Конец периода','Сравнение с','Сравнение по'][i]}
      <input type="date" required value={d} onChange={e=>{reset();setDates(dates.map((v,j)=>j===i?e.target.value:v))}}/></label>)}</div>
    <label><input type="checkbox" checked={compare} onChange={e=>{reset();setCompare(e.target.checked)}}/> Сравнить два закрытых периода</label>
    <p className="l-dim">ID из кабинета площадки, не номер договора. Даты — из шапки отчёта, а не даты отдельных операций.</p>
    </>}
    <div className="files"><label className="l-btn picker">{files.length?'Добавить XLSX':'Выбрать XLSX'}<input type="file" multiple accept=".xlsx" onChange={e=>{reset();setFiles([...files,...Array.from(e.target.files||[])]);e.target.value=''}}/></label>
    <span aria-live="polite">　Файлов: {files.length} из 12</span>
    <ol>{files.map((f,i)=><li key={i}>{f.name} <button type="button" onClick={()=>{reset();setFiles(files.filter((_,j)=>i!==j))}}>Убрать</button></li>)}</ol></div>
    <button className="l-btn main" disabled={!files.length}>{busy?'Проверяю…':'Рассчитать'}</button>
    <button className="l-btn" type="button" onClick={clear}>Очистить форму</button>
   </fieldset>
  </form>
  {data.error&&<p role="alert">{data.error}</p>}
  {data.comparison&&<Statement c={data.comparison} local/>}
  {review&&<div className="no-print"><p>{review.calculation}</p>
   {review.documents.map(d=><p key={d.index}>Файл № {d.index} · {d.note}</p>)}</div>}
  {data.view&&<div key={generation}>
   <OwnerReport data={data.view}/>
   <Journal data={data}/>
  </div>}
 </main>
}
createRoot(document.getElementById('root')!).render(<Desk/>)
