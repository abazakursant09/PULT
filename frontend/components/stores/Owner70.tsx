import {useState,useEffect} from 'react'
import type {PulseShop} from '@/lib/native-finance/types'
import {scope68,values68} from '@/lib/native-finance/settings68'
import {skuUnitPrice} from '@/lib/native-finance/money'

export function Owner70({shops}:{shops:PulseShop[]}){
  const scope=scope68(shops)
  const key=scope?'owner70:'+scope:null
  const [fields,set]=useState(['','','',''])
  const [notice,tell]=useState('')
  useEffect(()=>{
    try{set(values68(window.localStorage,key));tell('')}
    catch{tell('Хранилище браузера недоступно.')}
  },[key])
  const period=shops[0]?.periods[1]
  if(!period||shops.some(s=>s.periods[1]!==period))
    return <p>Загрузите отчёты всех магазинов за один период. Расходы разных периодов не объединяются.</p>
  function save(){
    if(!key||fields.slice(0,3).some(v=>v.trim()&&skuUnitPrice(v)===null)){
      tell('Введите суммы в рублях с точностью до копейки.');return
    }
    try{
      window.localStorage.setItem(key,JSON.stringify(fields))
      window.dispatchEvent(new Event('history241'))
      tell('Расчёт обновлён. Суммы сохранены в этом браузере для текущих отчётов.')
    }catch{tell('Не удалось сохранить суммы.')}
  }
  return <div className="space-y-2">
    <p>Расходы всех магазинов за {period.split('/').map(s=>s.split('-').reverse().join('.')).join(' – ')}. Укажите только то, что ещё не учтено в товарах. Если расходов нет, введите 0.</p>
    <div className="flex flex-wrap gap-2 items-end">{['Налоги, ₽','Постоянные, ₽','Прочие, ₽'].map((name,i)=>
      <label key={i} className="text-sm">{name}<input className="block w-36 decision-tool" aria-label={name} inputMode="decimal"
        value={fields[i]} onChange={e=>{set(fields.map((s,j)=>i===j?e.target.value:s));tell('Изменения ещё не применены.')}}/></label>)}
      <button className="decision-tool" onClick={save} type="button">Учесть расходы</button>
    </div>
    <span role="status">{notice}</span>
  </div>
}
