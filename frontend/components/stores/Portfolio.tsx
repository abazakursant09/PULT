import {useState} from 'react'
import type {PulseShop} from '@/lib/native-finance/types'
import type {compute} from './OwnerProfit'
import {queue} from '@/lib/native-finance/director'
import {formatDriverMoney as rub,skuUnitPrice as read} from '@/lib/native-finance/money'
import styles from '@/components/dashboard/cabinet.module.css'

type Values=Record<string,ReturnType<typeof compute>[]>
export function Portfolio({shops,values}:{shops:PulseShop[];values:Values}){
  const groups=new Map<string,PulseShop[]>()
  for(const s of shops){
    if(!s.profitBasis?.length||s.profitBasis.some(i=>i.direct))continue
    const key=s.periods.join(' → ')
    groups.set(key,[...(groups.get(key)??[]),s])
  }
  return <>{Array.from(groups.entries()).map(([title,list])=>
    <Group key={JSON.stringify(list.map(s=>[s.costScope,s.revision]))} title={title} shops={list} values={values}/>)}</>
}
function Group({shops,values,title}:{shops:PulseShop[];values:Values;title:string}){
  const [inputs,set]=useState(['','','',''])
  const [complete,check]=useState(false)
  const rows=shops.flatMap(s=>values[s.id]??[])
  if(!shops.every(s=>values[s.id]?.length===s.profitBasis?.length&&values[s.id]?.every((r,i)=>r.ready&&r.item===s.profitBasis?.[i])))return null
  const sum=(xs:bigint[])=>xs.reduce((a,b)=>a+b,BigInt(0))
  const totals=[sum(rows.map(r=>r.before)),sum(rows.map(r=>r.after))]
  const [a,b,c,d]=inputs.map(read)
  const net=complete&&a!==null&&b!==null&&c!==null&&d!==null?[totals[0]-a-b,totals[1]-c-d]:null
  const {entries,gain}=queue(rows)
  const factors=Array.from(new Set(rows.flatMap(r=>Object.keys(r.factors)))).map(label=>({label,v:sum(rows.map(r=>r.factors[label]??BigInt(0)))}))
  if(net)factors.push({label:'Расходы собственника',v:a!-c!},{label:'Налоги',v:b!-d!})
  return <section className={styles.contour+' mb-3 space-y-2'} aria-label="Итог по периоду">
    <h2 className="text-xl font-semibold">{shops.length>1?'Сводный результат':'Результат периода'} · {shops.map(s=>({wildberries:'WB',ozon:'Ozon',yandex:'ЯМ'}[s.market]??s.label)+' · '+s.label).join(' / ')}</h2>
    <p className="text-sm">{title}</p>
    <p>Вклад товаров {rub(totals[0])} → {rub(totals[1])} ({rub(totals[1]-totals[0],true)})</p>
    <p className="text-sm">Введите суммарные расходы указанных магазинов один раз. Поля отдельных магазинов ниже сюда не прибавляются.</p>
    <div className="flex flex-wrap gap-3 text-sm">{['Расходы ранее','Налоги ранее','Расходы сейчас','Налоги сейчас'].map((label,i)=>
      <label key={label}>{label}, ₽ <input className="rounded border bg-transparent w-24 px-2 py-1" inputMode="decimal" autoComplete="off" value={inputs[i]} onChange={e=>{const next=[...inputs];next[i]=e.target.value;set(next)}}/></label>)}</div>
    <label className="text-sm"><input type="checkbox" checked={complete} onChange={e=>check(e.target.checked)}/> Учтены все товары, расходы и налоги без повторов</label>
    {net&&<p className="text-xl font-semibold">Расчётная прибыль {rub(net[0])} → {rub(net[1])} ({rub(net[1]-net[0],true)})</p>}
    {entries.length>0&&<div className="text-sm mt-2">
      <b>Приоритеты за период</b>
      {entries.map(({row,report},i)=>{
        const shop=shops.find(s=>values[s.id].some(value=>value===row))!
        return <p key={i}>{i+1}. {shop.market} · {shop.label} · {row.item.sku} · {rub(row.after)} · {report.best?report.best.title+' '+rub(report.best.gain,true):report.stop?'Приостановить повторную закупку':report.driver?'Проверить: '+report.driver[0]:'Сверить себестоимость'}</p>
      })}
      {gain>BigInt(0)&&<p>Сценарий при прежнем спросе и неизменных налогах: {net?'прибыль':'вклад'} {rub((net?.[1]??totals[1])+gain)} ({rub(gain,true)}). Только один вариант на товар магазина, без затрат на внедрение.</p>}
    </div>}
    <div className="flex flex-wrap gap-3 text-sm">{factors.filter(f=>f.v!==BigInt(0)).map(f=><span key={f.label}>{f.label}: {rub(f.v,true)}</span>)}</div>
  </section>
}
