'use client'
import {useEffect,useState} from 'react'
import type {ProfitSku,ProfitPeriod,PulseShop} from '@/lib/native-finance/types'
import {Decision,History,useLedger} from './ProfitLedger'
import {TrialCard} from './TrialCard'
import {SellerProfile} from './SellerProfile'
import {review,queue,type Result} from '@/lib/native-finance/director'
import {formatDriverMoney as rub,skuUnitPrice,roundDriverDivision} from '@/lib/native-finance/money'

const b=BigInt, zero=b(0)
const sum=(values:bigint[])=>values.reduce((a,v)=>a+v,zero)
function balance(p:ProfitPeriod){
  return b(p.sales)+b(p.refunds)-b(p.fee)-b(p.delivery)-b(p.ads)-b(p.other)
}
export function compute(item:ProfitSku, prices:string[]){
  const [x,y]=item.pair
  const [a,c]=[0,1].map(i=>skuUnitPrice(prices[i]??''))
  const ready=(a!==null||!x.qty)&&(c!==null||!y.qty)
  const before=balance(x)-b(x.qty-x.previous)*(a??zero)
  const after=balance(y)-b(y.qty-y.current)*(c??zero)+b(y.previous)*(a??zero)
  const volume=x.qty?roundDriverDivision(b(y.qty-x.qty)*b(x.sales),b(x.qty)):zero
  const factors:Record<string,bigint>=x.qty?{'Объём продаж':volume,'Средняя цена':b(y.sales-x.sales)-volume}:{'Продажи без базы цены':b(y.sales)}
  Object.assign(factors,{
    'Комиссия':b(x.fee-y.fee),'Логистика':b(x.delivery-y.delivery),'Реклама':b(x.ads-y.ads),
    'Возвраты с восстановлением затрат':b(y.refunds-x.refunds)+b(y.previous-x.previous)*(a??zero)+b(y.current)*(c??zero),
    'Себестоимость продаж':b(x.qty)*(a??zero)-b(y.qty)*(c??zero),'Прочие расходы':b(x.other-y.other)
  })
  return {item,ready,before,after,factors,cost:c,beforeCost:a}
}
import {OwnerSummary} from './OwnerSummary'
export function OwnerProfit({items,shop,notify,compact}:{items:ProfitSku[];shop:PulseShop;compact?:boolean;notify:(id:string,rows:ReturnType<typeof compute>[])=>void}){
  const ledger=useLedger(shop,items)
  const {inputs,set}=ledger
  const [expenses,change]=useState(['',''])
  const [confirmed,confirm]=useState(false)
  const [shares,allocate]=useState<Record<number,string>>({})
  useEffect(()=>{
    const reset=()=>{set({});change(['','']);confirm(false)}
    window.addEventListener('pagehide',reset)
    return ()=>window.removeEventListener('pagehide',reset)
  },[set])
  const rows=items.map((item,i)=>compute(item,inputs[i]??[]))
  useEffect(()=>{notify(shop.id,items.map((item,i)=>compute(item,inputs[i]??[])))},[items,inputs,notify,shop.id])
  const ready=rows.every(r=>r.ready)
  const total=(i:0|1)=>sum(rows.map(r=>ready?(i?r.after:r.before):balance(r.item.pair[i])))
  const loss=rows.filter(r=>r.ready&&r.after<zero).sort((a,c)=>a.after<c.after?-1:a.after>c.after?1:0)
  const worst=loss[0]
  const drivers=(r:typeof rows[number])=>Object.entries(r.factors).filter(([,n])=>n!==zero).sort(([,a],[,c])=>a<c?-1:a>c?1:0)
  const first=worst&&drivers(worst)[0]
  const [fixed,tax]=expenses.map(skuUnitPrice)
  const direct=items.some(i=>i.direct)
  const net=ready&&confirmed&&!direct&&fixed!==null&&tax!==null?total(1)-fixed-tax:null
  const gross=ready&&!items.some(r=>r.net)?total(1)+sum(items.map(({pair:[,p]})=>b(p.fee)+b(p.delivery)+b(p.ads)+b(p.other))):null
  return <section className="my-4 space-y-2" aria-label="Вклад товаров">
    <OwnerSummary period={shop.periods[1]} contribution={ready?total(1):null} shared={zero} costs={expenses} complete={confirmed&&!direct} issues={direct?['Не подтверждена полнота начислений XLSX']:[]}/>
    <div hidden={compact} className="space-y-2">
    <h3 className="font-semibold text-xl">{ready?'После себестоимости':'До себестоимости'} · {rub(total(0))} → {rub(total(1))} ({rub(total(1)-total(0),true)})</h3>
    <p className="text-sm">{direct?'По строкам начислений XLSX. Полнота затрат не подтверждена.':'По сверенным SKU за два периода.'} Вклад до налогов и постоянных расходов.</p>
    {ready&&<p className="text-sm">Валовая прибыль до расходов площадки: {gross===null?'нет суммы до комиссии':rub(gross)} · маржинальный доход {rub(total(1))} · результат собственника: {net===null?'нужны полный учёт затрат и налоги':rub(net)}. {direct?'Расчёт только по видимым операциям.':''}</p>}
    <details className="text-sm"><summary className="cursor-pointer">Результат, налоги и приоритеты</summary>
    {worst?<p><b>Сначала {worst.item.sku} · {rub(worst.after)}.</b> {first&&first[1]<zero?'Сверьте статью «'+first[0]+'»: '+rub(first[1],true)+' к прошлому периоду. ':''}
      До безубыточности не хватает {rub(-worst.after)}. Проверьте расходы до повторной закупки.</p>:ready?<p>Отрицательного вклада нет.</p>:null}
    {ready&&<p>Плюс по товарам: {rub(sum(rows.filter(r=>r.after>zero).map(r=>r.after)))} · Минус: {rub(sum(loss.map(r=>r.after)))}</p>}
    {ready&&!direct&&<div className="space-y-2 py-2 border-t">
      <b>Результат магазина за второй период</b>
      <div className="flex flex-wrap gap-3 text-sm">{['Постоянные и прочие расходы','Налоги'].map((label,i)=>
        <label key={label}>{label}, ₽ <input className="w-28 rounded border px-2 py-1 bg-transparent" inputMode="decimal" autoComplete="off"
          placeholder="Уточните" value={expenses[i]} onChange={e=>{const next=[...expenses];next[i]=e.target.value;change(next)}}/></label>)}</div>
      <label className="text-sm"><input type="checkbox" checked={confirmed} onChange={e=>confirm(e.target.checked)}/> Все товары учтены. Ввожу только долю магазина без повторных расходов.</label>
      <p>{net===null?'Укажите обе суммы, включая явный ноль, и подтвердите полноту данных.':'Расчётная чистая прибыль магазина: '+rub(net)}</p>
    </div>}
    {ready&&<Priorities rows={rows} total={total(1)} net={net}/>}
    {net!==null&&<details className="text-sm space-y-2"><summary className="cursor-pointer">Прибыль каждого SKU после расходов и налогов</summary>
      <p>Укажите известную долю расходов и налогов в рублях для каждого товара. Это разбивка уже вычтенной суммы, а не новый расход. Расчёт на экране, без сохранения.</p>
      {rows.map((r,i)=><label className="block" key={i}>{r.item.sku} · доля, ₽ <input className="w-28 border rounded bg-transparent" value={shares[i]??''} onChange={e=>allocate({...shares,[i]:e.target.value})}/></label>)}
      {rows.every((_,i)=>skuUnitPrice(shares[i]??'')!==null)&&sum(rows.map((_,i)=>skuUnitPrice(shares[i])!))===fixed!+tax!?
        rows.map((r,i)=><p key={i}>{r.item.sku} · прибыль {rub(r.after-skuUnitPrice(shares[i])!)}</p>):
        <p>Доли всех товаров должны дать ровно {rub(fixed!+tax!)}. До сверки показываем только вклад.</p>}
    </details>}
    </details>
    <History ledger={ledger}/>
    <SellerProfile shop={shop} items={items} expenses={expenses} change={change} prices={inputs} savePrices={()=>ledger.save()===true}
      restore={p=>{confirm(false);ledger.restore(p)}} history={ledger.book.prices}/>
    {direct&&ready&&fixed!==null&&tax!==null&&<p>После введённых расходов и налогов по видимым строкам: {rub(total(1)-fixed-tax)}. Это не подтверждённая чистая прибыль.</p>}
    <details className="text-sm"><summary className="cursor-pointer">Прогноз спроса и сценарии на неделю</summary>
    {items.map((item,i)=>item.trial?<TrialCard key={item.sku} sku={item.sku} trial={item.trial} cost={skuUnitPrice(inputs[i]?.[1]??'')}/>:null)}
    {!items.some(v=>v.trial)&&<p className="text-sm">Для недельного прогноза нужны история спроса без дефицита, остатки, сравнение цен и закрытые возвраты. Без контрольной группы дополнительную прибыль рекламы не оцениваем.</p>}
    </details>
    {rows.map((r,i)=><div key={r.item.sku} className="border-t py-2 text-sm">
      <div className="flex flex-wrap gap-3 justify-between items-center">
        <b>{r.item.sku} · {r.item.unit}</b>
        {['Ранее','Сейчас'].map((label,j)=>r.item.pair[j].qty>0&&<label key={label}>{label}, ₽ <input className="w-24 rounded border bg-transparent px-2 py-1" autoComplete="off" inputMode="decimal" placeholder="Не задано"
          aria-label={r.item.sku+' '+label} value={inputs[i]?.[j]??''} onChange={e=>{
            const pair=[...(inputs[i]??[])];pair[j]=e.target.value;set({...inputs,[i]:pair})
          }}/></label>)}
        <b>{r.ready?rub(r.after)+' ('+rub(r.after-r.before,true)+')':'До затрат на товар: '+rub(balance(r.item.pair[1]))}</b>
      </div>
      {r.ready&&<details><summary className="cursor-pointer">Порог цены и варианты действий · {r.item.sku}</summary>
      <Threshold row={r}/>
      {r.ready&&<Decision ledger={ledger} item={r.item} before={r.before} after={r.after}/>}
      </details>}
      {r.ready?<details><summary className="cursor-pointer">Почему изменился вклад · {r.item.net?'после комиссии':r.item.direct?'по начислениям':'комиссия вычтена отдельно'}</summary>
        <p>Было {rub(r.before)} → стало {rub(r.after)}</p>
        {drivers(r).map(([k,v])=><p key={k}>{k}: {rub(v,true)}</p>)}
      </details>:<p>Для расчёта укажите цену за каждый период продаж в рублях, до двух знаков после запятой.</p>}
    </div>)}
    </div>
  </section>
}

function Threshold({row}:{row:Result}){
  const report=review(row)!
  const {price,cap}=report
  return <div className="my-1">
    <p>{price===null?'Для цены сверьте выкупы, комиссию и возвраты исходных продаж.':
      'Минимум '+(row.item.net?'после комиссии':row.item.direct?'по начислениям':'за единицу')+' · '+rub(price)+'. '}
      {cap===null?'Сверьте сторно рекламы':cap<zero?'Даже без рекламы не хватает '+rub(-cap):'Предел рекламы за период · '+rub(cap)}.
      {' '}При прежних объёме, доле комиссии и возвратах, до налогов и постоянных затрат.</p>
    {report.options.map(o=><p key={o.kind}>{o.title}: ориентир {rub(o.target)} {o.kind==='price'?(row.item.net?'после комиссии за единицу':'за единицу'):'за период'} · {rub(o.gain,true)}</p>)}
  </div>
}

function Priorities({rows,total,net}:{rows:Result[];total:bigint;net:bigint|null}){
  const {entries,gain}=queue(rows)
  if(!entries.length)return null
  return <div className="text-sm space-y-1 py-2 border-t">
    <b>Что проверить первым</b>
    {entries.map(({row,report:r},i)=><p key={row.item.sku}>{i+1}. {row.item.sku} · {rub(row.after)}.{' '}
      {r.stop?'Два убыточных периода. Приостановите повторную закупку до сверки. ':''}
      {r.best?r.best.title+' · '+rub(r.best.gain,true)+'. ':row.after<zero?'Проверьте порог цены перед закупкой. ':''}
      {r.driver&&'Главный минус к прошлому периоду: '+r.driver[0]+' '+rub(r.driver[1])+'.'}</p>)}
    {gain>zero&&<p>Если вернуть прежний уровень на единицу: {net===null?'вклад':'прибыль'} {rub((net??total)+gain)} ({rub(gain,true)}).
      Один вариант на SKU, без снижения продаж и новых затрат, налоги неизменны. Это сценарий, не гарантия.</p>}
  </div>
}
