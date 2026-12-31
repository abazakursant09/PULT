import {useState} from 'react'
import type {Insight} from '@/lib/native-finance/types250'
import {value539} from '@/lib/native-finance/value539'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'

export function Value539({row}:{row:Insight}){
  const [fee,setFee]=useState('')
  const [rate,setRate]=useState('')
  if(row.status!=='model'||row.amount==null||row.amount<=0n)return null
  const scenario=value539(row,fee,rate)
  return <details data-value539>
    <summary>Окупится ли действие?</summary>
    <p>Ожидаемый прирост: {rub(row.amount)}. Учитывайте только дополнительные затраты за этот период.</p>
    <div className="flex flex-wrap gap-3">
      <label>Затраты на внедрение, ₽ <input className="decision-tool w-28" inputMode="decimal" value={fee} onChange={e=>setFee(e.target.value)}/></label>
      <label>Какая часть прироста реализуется, % <input className="decision-tool w-24" inputMode="decimal" value={rate} onChange={e=>setRate(e.target.value)}/></label>
    </div>
    <div role="status">
      {fee.trim()&&rate.trim()?<>
        <strong>{scenario.title}{scenario.amount!=null?' · '+rub(scenario.amount,true):''}</strong>
        <p>{scenario.detail.split(' Источник: ')[0]}</p>
        <p>{scenario.action}</p>
      </>:<p>Укажите обе оценки для сценария. Они не изменят прибыль магазина.</p>}
    </div>
  </details>
}
