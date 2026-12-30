import {useState} from 'react'
import {write389,flush389} from '@/lib/native-finance/history389'
import {key239} from '@/lib/native-finance/pilot239'
import {fingerprint469} from '@/lib/native-finance/expenses469'
import {parse85} from '@/lib/native-finance/budget85'
import type {Shop82} from '@/lib/native-finance/economy82'

export function Profit239({shop}:{shop:Shop82}){
 const [msg,tell]=useState('')
 const [initial]=useState(()=>{
   try{
     const raw=JSON.parse(localStorage.getItem(key239(shop))||'[]')
     if(Array.isArray(raw)&&(raw.length===3||raw.length===4)){
       const values=raw.slice(0,3)
       if(values.every(x=>typeof x==='string'&&parse85(x)!=null))
         return {values,confirmed:raw[3]===fingerprint469(shop)}
     }
   }catch{}
   return {values:[],confirmed:false}
 })
 const [recheck,setRecheck]=useState(initial.values.length===3&&!initial.confirmed)
 const [pending,busy]=useState(false)
 return <form data-profit239 className="mt-3 space-y-2" onSubmit={async e=>{
   e.preventDefault()
   if(pending)return
   const data=new FormData(e.currentTarget)
   const input=[0,1,2].map(i=>String(data.get('cost'+i)??'').trim())
   if(input.some(x=>parse85(x)==null))return tell('Заполните три суммы. Если расхода не было, укажите 0.')
   try{
     const k=key239(shop)
     if(!k)throw Error('scope')
     busy(true)
     tell('Сохраняем расходы…')
     write389(localStorage,k,JSON.stringify([...input,fingerprint469(shop)]))
     await flush389()
     setRecheck(false)
     window.dispatchEvent(new Event('history241'))
     tell('Сохранено для этого магазина и периода.')
   }catch{tell('Изменения не сохранены. В полях остался черновик. Обновите страницу и сверьте расходы.')}
   finally{busy(false)}
 }}>
   <p>За {shop.periods[1].replace('/',' — ')} · в рублях</p>
   <p className="s61hint">Только расходы сверх XLSX и затрат на единицу. Общие расходы бизнеса не повторяйте в нескольких магазинах.</p>
   {recheck&&<p role="alert" className="s61hint">Прежние суммы показаны только для сверки. Проверьте их по текущей выгрузке и подтвердите заново.</p>}
   <div className="flex flex-wrap gap-2">{['Налоги','Постоянные','Прочие'].map((label,i)=>
     <label key={i}>{label} <input className="decision-tool w-28" inputMode="decimal" name={'cost'+i} defaultValue={initial.values[i]??''}/></label>)}</div>
   <button type="submit" disabled={pending} className="decision-tool">{recheck?'Подтвердить расходы и пересчитать прибыль':'Пересчитать прибыль'}</button>
   <p role="status" className="s61hint">{msg}</p>
 </form>
}
