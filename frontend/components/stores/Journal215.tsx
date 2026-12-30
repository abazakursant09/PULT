import {useEffect,useState} from 'react'
import type {PulseShop} from '@/lib/native-finance/types'
import {formatDriverMoney} from '@/lib/native-finance/money'
import type {Receipt} from './Record214'
import styles from '@/components/dashboard/cabinet.module.css'

type Saved={snapshot:Receipt;qty:number;label:string}
type Closed=Receipt&{status:string;net:number;variance:number;arrival215?:{reason:string;ref?:string}}
type Clues={refs:string[];message:string}
import {ReceiptCard,type Receipt216} from './Recovery217'
const money=(n:number)=>formatDriverMoney(BigInt(n))
const fields=['batch','sku','market','store','start','end','deadline'] as const

function localPlans(shop:PulseShop){
  const plans:Saved[]=[]
  if(!shop.costScope)return plans
  const prefix=JSON.stringify(['plan214',shop.costScope]).slice(0,-1)+','
  for(const key of Object.keys(localStorage)){
    if(!key.startsWith(prefix))continue
    try{
      const value:Saved=JSON.parse(localStorage.getItem(key)??'null')
      const s=value.snapshot
      if(!s||s.market!==shop.market||!fields.every(k=>typeof s[k]==='string'&&s[k].trim())
        ||!['fast','move'].includes(s.decision)||!Number.isSafeInteger(s.forecast)||s.forecast<=0
        ||typeof value.label!=='string'||!Number.isSafeInteger(value.qty)||value.qty<=0)continue
      const id=JSON.stringify([shop.market,shop.id,s.sku])
      if(JSON.stringify(['plan214',shop.costScope,id,s.batch])===key)plans.push(value)
    }catch{continue}
  }
  return plans.sort((a,b)=>b.snapshot.start.localeCompare(a.snapshot.start))
}

export function Journal215({shop}:{shop:PulseShop}){
  const [plans,setPlans]=useState<Saved[]>([])
  const data=shop as {calendar210?:{journal215?:Closed[]};signals?:{portfolio?:{actions215?:Clues}}}
  const clues=data.signals?.portfolio?.actions215
  useEffect(()=>{
    const refresh=()=>{try{setPlans(localPlans(shop))}catch{setPlans([])}}
    refresh()
    window.addEventListener('plan215',refresh)
    window.addEventListener('storage',refresh)
    return ()=>{window.removeEventListener('plan215',refresh);window.removeEventListener('storage',refresh)}
  },[shop])
  const receipts=(shop as {receipts216?:Receipt216[]}).receipts216??[]
  if(!plans.length&&!clues&&!receipts.length)return null
  return <section data-journal215 className={styles.contour+' mb-3 space-y-2 text-sm tabular-nums'}>
    <b>Проверка поставок · {shop.label}</b>
    {receipts.map(r=><ReceiptCard key={JSON.stringify(r)} original={r} market={shop.market} scope={shop.costScope}/> )}
    {plans.map(({snapshot:s,qty,label})=>{
      const row=data.calendar210?.journal215?.find(r=>r.sku===s.sku&&r.batch===s.batch)
      const same=row&&row.decision===s.decision&&row.start===s.start&&row.end===s.end&&row.deadline===s.deadline
      return <div key={JSON.stringify([s.sku,s.batch])} className="border-t pt-2" data-entry215>
        <p><b>{s.sku} · партия {s.batch}</b> · {label} · {qty} шт. к {s.deadline} · прогноз {money(s.forecast)}</p>
        {same&&row.arrival215&&<p>{row.arrival215.reason} {row.arrival215.ref}</p>}
        {same&&row.status==='ok'&&row.forecast===s.forecast?
          <p>По партии: {money(row.net)} · отклонение {money(row.variance)}. Учтено в итогах один раз.</p>:
          <p>{row&&(!same||row.status==='ok')?'Параметры партии расходятся с сохранённым планом.':'Эффект не подтверждён.'} Сверьте документ приёмки{ s.decision==='move'?' и маршрут перемещения':''} и расходы на партию.</p>}
      </div>
    })}
    {clues&&<details open={plans.length>0}>
      <summary>Что видно в последней загрузке XLSX</summary>
      <p>{clues.message}</p>
      {clues.refs.map(ref=><p key={ref}>{ref}</p>)}
    </details>}
  </section>
}
