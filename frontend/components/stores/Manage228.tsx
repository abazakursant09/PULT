import {useState,useEffect,useMemo} from 'react'
import type {Input} from '@/lib/native-finance/types228'
import {conditions,rubles} from '@/lib/native-finance/conditions228'
import {match} from '@/lib/native-finance/match228'
import {options} from '@/lib/native-finance/options228'
import {solve} from '@/lib/native-finance/solve228'
import {download} from '@/lib/native-finance/export228'
import {record,type Record228} from '@/lib/native-finance/ledger228'
import {formatDriverMoney} from '@/lib/native-finance/money'
import {active,control,localDay} from '@/lib/native-finance/control229'
import {remaining} from '@/lib/native-finance/remaining229'
import {Delivery229} from './Delivery229'
import {Documents230} from './Documents230'
import {actual} from '@/lib/native-finance/actual231'
import {stats} from '@/lib/native-finance/stats231'
import {trend} from '@/lib/native-finance/trend231'
import {risk} from '@/lib/native-finance/risk231'
import {ask} from '@/lib/native-finance/ask231'
import {cycles} from '@/lib/native-finance/cycles232'
import {strategy,decision} from '@/lib/native-finance/strategy232'
import {Strategy232} from './Strategy232'
import {settings233,finance233} from '@/lib/native-finance/finance233'
import {FinanceInputs233,FinanceResult233} from './Finance233'
import {calendar,finishCalendar} from '@/lib/native-finance/calendar234'
import {CalendarInputs,CalendarResult} from './Calendar234'
import {Director235,Regular235} from './Director235'
import {snapshot236,type Bridge} from '@/lib/native-finance/home236'
import {obligations} from '@/lib/native-finance/obligations234'

export type Source228={editor:Input;version:string;scope:string;cycle:string}
const money=(v:number)=>formatDriverMoney(BigInt(v))
const market:Record<string,string>={wildberries:'WB',ozon:'Ozon',yandex:'Яндекс Маркет'}
const reason=(e:unknown)=>e instanceof Error?e.message:'Проверьте условия заказа'
type Edits=Record<string,string>
const fields=['minimum','freight','free'] as const
const labels={minimum:'Минимум, ₽',freight:'Доставка, ₽',free:'Бесплатно от, ₽'}
function calculate(base:Input,edit:Edits,history:Record228[],scope:string,cycle:string){
  let input=structuredClone(base)
  if(edit.b!=null)input.budget=rubles(edit.b)
  Object.values(input.terms).forEach((t,i)=>{
    for(const k of fields){
      const v=edit[k+i]
      if(v!=null){
        if(k==='free'&&!v.trim())t.free=null
        else t[k]=rubles(v)
      }
    }
    t.enabled=edit['skip'+i]!=='1'
  })
  input.rates.forEach((r,i)=>{
    if(edit['p'+i]!=null){
      r.price=rubles(edit['p'+i])
      if(r.price!==base.rates[i].price)r.ref='Цена продавца · '+r.ref
    }
  })
  input.needs.forEach((n,i)=>n.offers.forEach((o,j)=>{
    const k=i+'-'+j
    o.article=edit['a'+k]??o.article
    o.confirmed=edit['c'+k]==null?o.confirmed:edit['c'+k]==='1'
  }))
  conditions(input)
  match(input)
  const ledger=control(history,input.budget)
  const archive=cycles(localStorage,scope,cycle,history)
  const facts=actual(archive.rows)
  const suppliers=stats(facts)
  const changes=trend(facts,input)
  const deadline=edit.days?Number(edit.days):null
  if(deadline!==null&&(!Number.isSafeInteger(deadline)||deadline<1))throw Error('Укажите срок в целых днях от одного.')
  input=remaining(input,ledger.rows,ledger.covered)
  const reserved=ledger.rows.reduce((sum,row)=>{
    const v=(row as {storage233?:number}).storage233??0
    if(!Number.isSafeInteger(v)||v<0||!Number.isSafeInteger(sum+v))throw Error('Проверьте резерв хранения в журнале.')
    return sum+v
  },0)
  input.budget=Math.max(0,ledger.balance.free-reserved)
  input=risk(input,suppliers,deadline)
  const dated=edit.calendar==='yes'
  const settings=settings233(dated?{...edit,reserve233:'0',bills233:'0',billDay233:'0',receipts233:'0',receiptDay233:'0'}:edit,input.budget)
  const original=(settings||dated)&&input.budget&&input.needs.length?solve(input.needs.map(n=>options(n,input)),input):null
  const extra=original&&settings?original.orders.flatMap(o=>o.lines).reduce((s,l)=>s+l.qty*settings.days*settings.daily,0):0
  const cal=calendar(edit,ledger.rows,reserved,(original?.cost??0)+extra)
  if(cal){
    input.budget=Math.min(input.budget,cal.decision.limit)
    if(settings)settings.safe={limit:input.budget,day:0,gap:0}
  }
  if(settings)input.budget=Math.min(settings.safe.limit,input.budget)
  const targets=input.budget?ask(input):[]
  const groups=input.budget?input.needs.map(n=>options(n,input)):[]
  const best=groups.length?solve(groups,input):{orders:[],cost:0,gain:0}
  const review=strategy(archive,facts,input,groups,best,!settings&&edit.mode==='split')
  const finance=finance233(settings,input,groups,original??best,review.choices)
  if(finance){
    review.plan=finance.plan
    review.mix=null
    review.fallback=[]
    review.choices=[]
  }
  const plan=review.plan
  const calendarResult=finishCalendar(cal,plan.cost+(finance?.carry.storage??0))
  return {...plan,...ledger,reserved,review,finance,calendarResult,targets,suppliers,changes,needed:input.needs.length,budget:input.budget,orders:plan.orders.map(o=>({...o,url:download(o)}))}
}
export function Manage228({source,contribution=null,period,stamp='',publish,inventory}:Bridge&{source:Source228;contribution?:number|null;period?:string}){
  const {editor:base,cycle,scope,version}=source
  const key='orders228:'+scope+':'+cycle
  const [edit,setEdit]=useState<Edits>({})
  const [history,setHistory]=useState<Record228[]>([])
  const [ready,setReady]=useState(false)
  const [message,setMessage]=useState('')
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem(key)||'[]')
      control(saved,base.budget)
      setHistory(saved)
      setEdit(JSON.parse(localStorage.getItem(key+':'+version)||'{}'))
      setReady(true)
    }catch{setMessage('Не удалось прочитать историю в этом браузере. Проверьте локальное хранилище.')}
  },[key,version,base.budget])
  function update(patch:Edits,reset=false){
    const next=reset?{}:{...edit,...patch}
    setEdit(next)
    try{localStorage.setItem(key+':'+version,JSON.stringify(next));setMessage('')}
    catch{setMessage('Изменения действуют только до перезагрузки.')}
  }
  function save(fn:()=>Record228[]){
    try{
      const next=fn()
      obligations(control(next,base.budget).rows,localDay())
      if((localStorage.getItem(key)||'[]')!==JSON.stringify(history))throw new Error('История изменилась. Обновите страницу.')
      localStorage.setItem(key,JSON.stringify(next))
      setHistory(next)
      setMessage('История обновлена в этом браузере.')
      return true
    }catch(e){setMessage(reason(e));return false}
  }
  const result=useMemo(()=>{
    try{return calculate(base,edit,history,scope,cycle)}catch(e){return {error:reason(e)}}
  },[base,edit,history,scope,cycle])
  const summary=JSON.stringify(ready&&!('error' in result)?snapshot236(stamp,result.calendarResult,edit,contribution,period):null)
  useEffect(()=>{publish?.(JSON.parse(summary))},[summary,publish])
  useEffect(()=>()=>publish?.(null),[publish])
  function field(label:string,id:string,value:number|null){
    return <label className="grid gap-1">{label}
      <input className="border rounded px-2 py-1 w-32" aria-label={label} inputMode="decimal"
        value={edit[id]??(value==null?'':(value/100).toFixed(2).replace('.',','))}
        onChange={e=>update({[id]:e.target.value})}/></label>
  }
  if(!ready)return <p>{message||'Загружаем условия закупки…'}</p>
  return <div data-manage228 className="space-y-3">
    <div className="flex gap-4 items-end flex-wrap">{field('Бюджет, ₽','b',base.budget)}
      <label className="grid gap-1">Срок, дней<input className="border rounded px-2 py-1 w-32" placeholder="Без лимита" inputMode="numeric" value={edit.days??''} onChange={e=>update({days:e.target.value})}/></label>
      <span>{cycle}</span>
      <button className="decision-tool" onClick={()=>update({},true)}>Вернуть исходные условия</button>
    </div>
    <details><summary className="cursor-pointer font-semibold">Поставщики, цены и артикулы</summary>
      {Object.entries(base.terms).map(([name,t],i)=><div key={name} className="border-t py-2 space-y-2">
        <label><input type="checkbox" checked={edit['skip'+i]!=='1'} onChange={e=>update({['skip'+i]:e.target.checked?'0':'1'})}/> {name}</label>
        <div className="flex gap-3 flex-wrap">{fields.map(k=><div key={k}>{field(labels[k],k+i,t[k])}</div>)}</div>
        <div className="flex gap-3 flex-wrap">{base.rates.map((r,j)=>r.supplier===name&&<div key={j}>
          {field(r.article+' от '+r.minimum+' '+r.unit+' · ₽','p'+j,r.price)}
        </div>)}</div>
      </div>)}
      <p>Пустой порог бесплатной доставки означает, что доставка всегда платная.</p>
      {base.needs.map((n,i)=>n.offers.map((o,j)=>{
        const k=i+'-'+j
        return <div className="flex gap-3 flex-wrap items-center" key={k}>
          <label>{n.product} · {o.supplier} · артикул <select className="border" value={edit['a'+k]??o.article}
            onChange={e=>update({['a'+k]:e.target.value,['c'+k]:'0'})}>
            {Array.from(new Set(base.rates.filter(r=>r.supplier===o.supplier&&r.unit===n.unit).map(r=>r.article))).map(a=><option key={a}>{a}</option>)}
          </select></label>
          <label><input type="checkbox" checked={edit['c'+k]==null?o.confirmed:edit['c'+k]==='1'}
            onChange={e=>update({['c'+k]:e.target.checked?'1':'0'})}/> Соответствие подтверждено</label>
        </div>
      }))}
    </details>
    <FinanceInputs233 edit={edit} update={update}/>
    <CalendarInputs edit={edit} update={update} base={base}/>
    {edit.calendar==='yes'&&<Regular235 edit={edit} update={update}/>}
    {message&&<p role="status">{message}</p>}
    {'error' in result?<p role="alert">{result.error}</p>:<>
      {result.calendarResult&&<CalendarResult data={result.calendarResult}/>}
      {result.calendarResult&&<Director235 c={result.calendarResult} gain={result.finance?.net??result.gain} contribution={contribution} period={period} edit={edit} update={update} inventory={inventory}/>}
      {!!result.rows.length&&<div data-balance229 className="border-t pt-2 space-y-2">
        <b>Оформлено {money(result.balance.committed)} · оплачено {money(result.balance.paid)} · к оплате {money(result.balance.due)}</b>
        <p>Свободно до прочих платежей: {money(Math.max(0,result.balance.free-result.reserved))}{result.reserved>0&&' · резерв хранения '+money(result.reserved)}{result.balance.over+result.reserved>result.balance.free&&' · сверх бюджета '+money(result.balance.over+result.reserved-result.balance.free)}</p>
        {result.schedule.map(s=><p key={s.index}>{result.rows[s.index].order.name} · {s.label} · {s.expected??'срок неизвестен'}</p>)}
        {result.scores.map(s=><p key={s.name}>{s.name} · закрыто: {s.orders} · годных от заказа: {s.quality}% · в срок: {s.dated?s.onTime+' из '+s.dated:'нет дат'} · затраты {money(s.amount)} · индекс цены: {s.priceIndex===null?'нет сравнения':s.priceIndex+'%'}</p>)}
      </div>}
      <div data-suppliers231 className="border-t pt-2 space-y-2">
        <b>Выбор поставщика · история закрытых закупок</b>
        {!result.suppliers.length&&<p>Нет закрытых поставок. Расчёт по условиям предложений.</p>}
        {result.suppliers.map((s,i)=><div key={i}>
          <b>{s.product} · {s.supplier} · {s.article} — {s.perGood===null?'нет годных':money(s.perGood)+' за годную единицу'}</b>
          <p>{money(s.cost)} с расходами за вычетом возврата денег · годных с заменами {s.usable} из {s.qty} · заказов: {s.orders} · медиана: {s.days} дн. · опозданий: {s.dated?s.late+' из '+s.dated:'нет сроков'}</p>
        </div>)}
        {result.changes.filter(c=>c.delta!==0).map((c,i)=><p key={i}>{c.supplier} · {c.article}: {money(c.old)} → {money(c.price)} · изменение затрат на {c.qty} шт.: {money(c.delta)} без доставки</p>)}
        <p>Выбираем план по ожидаемой прибыли. Учитываем долю годных в закрытых поставках, если она хуже заявки. {edit.days?'Исключаем предложения без истории или с медианой дольше лимита.':'Без лимита срока допускаем и новых поставщиков.'}</p>
        {!result.finance&&result.targets.length>0&&<details data-ask231><summary className="cursor-pointer">Переговоры · если покупать позицию отдельно</summary>
          {result.targets.map((c,i)=><p key={i}>{c.product} · {c.supplier} · {c.article} · {money(c.price)} — {c.ask!==null&&c.ask<c.price?'запросить '+money(c.ask)+' · экономия с доставкой '+money(c.saving)+' · ':''}{c.reason}</p>)}
        </details>}
      </div>
      {result.finance?<FinanceResult233 f={result.finance} dated={!!result.calendarResult}/>:<Strategy232 review={result.review} toggle={mode=>update({mode})}/>}
      <p><b>Новые заказы с доставкой и упаковкой: {money(result.cost)} · остаток лимита {money(result.budget-result.cost-(result.finance?.carry.storage??0))}</b></p>
      {!result.finance&&!!result.orders.length&&<p>Ожидаемый результат по новым заказам: {money(result.gain)}</p>}
      {base.needs.map(n=>{
        const known=result.covered.find(c=>c.product===n.product&&c.unit===n.unit)
        const count=result.orders.flatMap(o=>o.lines).filter(l=>l.product===n.product).reduce((s,l)=>s+l.good,0)+(known?known.accepted+known.transit:0)
        return <div className="border-t pt-2" key={n.product}>
          <b>{n.product} · покрыто {Math.min(count,n.qty)} из {n.qty} {n.unit}{count<n.qty?' · осталось '+(n.qty-count):''}</b>
          {known&&<p>Принято годных: {known.accepted} · в пути: {known.transit}</p>}
          <p>{n.parts.map(r=>market[r.market]+' '+r.store+' / SKU '+r.sku+': '+r.qty).join(' + ')}</p>
        </div>
      })}
      {!result.orders.length&&<p>{result.needed?'Подходящего заказа нет. Проверьте бюджет, минимальные партии и цены.':'Потребность закрыта приёмкой и поставками в пути.'}</p>}
      {result.orders.map(({url,...o},i)=><div key={o.name} className="border-t pt-2">
        <b>{o.name} · с расходами {money(o.goods+o.packing+o.shipping)}</b>
        {o.lines.map(l=><p key={l.product}>{l.product} · арт. {l.article}: {l.qty} {l.unit} × {money(l.price)} = {money(l.goods)} · ожидается годных {l.good}</p>)}
        <p>Упаковка {money(o.packing)} · доставка {money(o.shipping)}</p>
        <div className="flex gap-3 flex-wrap py-2">
          <a className="decision-tool" download={'purchase-'+(i+1)+'.xlsx'} href={url}>Скачать заказ · {o.name}</a>
          <button className="decision-tool" onClick={()=>save(()=>{
            const next=record(history,o,localDay())
            if(next!==history)Object.assign(next[next.length-1],{decision:decision(o,result.review),
              storage233:result.finance?o.lines.reduce((s,l)=>s+l.qty,0)*result.finance.days*result.finance.daily:0})
            return next
          })}>Записать в историю · {o.name}</button>
        </div>
        <details><summary>Строки прайса</summary>{o.lines.map(l=><p key={l.product}>{l.article}: {l.ref}</p>)}</details>
      </div>)}
    </>}
    <p>Excel включает упаковку и доставку. Заказы не отправляются. Условия и история хранятся в этом браузере.</p>
    <details data-history228><summary className="cursor-pointer font-semibold">История заказов за цикл · {history.length}</summary>
      {history.map(({order,date,received},i)=><div className="border-t py-2" key={i}>
        <b>{date} · {order.name} · {money(order.goods+order.packing+order.shipping)} · {!active(history[i])?'Черновик':received.every((q,j)=>q===order.lines[j].qty)?'Получено полностью':received.some(Boolean)?'Получено частично':'Без поступлений'}</b>
        <Delivery229 entry={history[i]} save={fn=>save(()=>history.map((r,j)=>i===j?fn():r))}/>
        {active(history[i])&&<Documents230 scope={scope} row={history[i] as import('@/lib/native-finance/types229').Live} save={entry=>save(()=>history.map((r,j)=>i===j?entry:r))}/>}
      </div>)}
    </details>
  </div>
}

