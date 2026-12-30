import {useEffect,useState} from 'react'
import {integer68,values68,scope68,itemKey68,savedKey68} from '@/lib/native-finance/settings68'
import {snapshot69} from '@/lib/native-finance/snapshot69'
import type {PulseShop} from '@/lib/native-finance/types'
import {skuUnitPrice} from '@/lib/native-finance/money'
import type {Proposal68} from '@/lib/native-finance/capital68'

export function Controls68({shops,sku}:{shops:PulseShop[];sku?:string}){
  const key=sku?itemKey68(shops[0],sku):scope68(shops)
  const source=sku?snapshot69(shops[0],sku):null
  const stock=source?.stock??null,incoming=source?.incoming??null,days=source?.days??null
  const labels=sku?['Доступно, шт.','В пути, шт.','До выплаты, дней','Код одинакового товара']:
    ['Деньги, ₽','Резерв, ₽','Платежи до выплаты, ₽','Срок вложения, дней']
  const [data,edit]=useState(['','','',''])
  const [notice,tell]=useState('')
  useEffect(()=>{
    try{
      const values=values68(window.localStorage,key)
      if(stock!==null)values[0]=String(stock)
      if(incoming!==null)values[1]=String(incoming)
      if(days!==null)values[2]=String(days)
      edit(values)
      tell('')
    }catch{tell('Хранилище браузера недоступно.')}
  },[key,stock,incoming,days])
  function apply(){
    const clean=data.map(v=>v.trim())
    if(!key||clean.some((v,i)=>v!==''&&(sku?i<3&&(integer68(v)===null||i===2&&!integer68(v)):
      i===3?!integer68(v):skuUnitPrice(v)===null))){
      tell('Проверьте суммы, целые количества и положительные сроки.');return
    }
    try{
      window.localStorage.setItem(key,JSON.stringify(clean))
      window.dispatchEvent(new Event('history241'))
      tell('Пересчитано. Данные сохранены в этом браузере.')
    }catch{tell('Не удалось сохранить данные.')}
  }
  return <div className="space-y-2 my-2">
    <div className="flex flex-wrap gap-2 items-end">
      {labels.map((name,i)=><label className="text-sm" key={name}>{name}
        <input className="block w-36 decision-tool" readOnly={[stock,incoming,days,null][i]!==null} aria-label={name} maxLength={48}
          value={data[i]} inputMode={sku&&i===3?'text':'decimal'} onChange={e=>{
            edit(data.map((v,j)=>j===i?e.target.value:v));tell('Изменения ещё не применены.')
          }}/></label>)}
      <button className="decision-tool" type="button" onClick={apply}>{sku?'Учесть запас':'Распределить'}</button>
    </div>
    {sku&&<p className="s61hint">{[stock,incoming,days].some(n=>n!==null)&&'Из XLSX: '+labels.slice(0,3).filter((_,i)=>[stock,incoming,days][i]!==null).join(' · ')+'. '}Срок от закупки до выплаты. Одинаковый код — только для одного товара в той же упаковке на разных площадках.</p>}
    {!!source?.refs.length&&<details><summary>Строки складского отчёта</summary>{source.refs.join('; ')}</details>}
    <span role="status">{notice}</span>
  </div>
}

export function Save68({shops,rows}:{shops:PulseShop[];rows:Proposal68[]}){
  const [notice,tell]=useState('')
  const picks=rows.flatMap(r=>r.pick?[r.pick]:[])
  if(!picks.length)return null
  function save(){
    try{
      const pairs=shops.flatMap(s=>{
        const part=picks.filter(p=>p.store===s.id)
        return part.length?[[savedKey68(s,s.periods[1]),JSON.stringify(part,(_,v)=>typeof v==='bigint'?String(v):v)]]:[]
      })
      if(pairs.some(([k])=>window.localStorage.getItem(k)!==null)){
        tell('План уже зафиксирован. Исходный прогноз не изменён.');return
      }
      for(const [k,v] of pairs)window.localStorage.setItem(k,v)
      tell('Прогноз сохранён для следующей сверки. Заказ не отправлен.')
    }catch{tell('Проверьте сохранение плана в браузере.')}
  }
  return <div className="flex flex-wrap gap-2"><button type="button" className="decision-tool" onClick={save}>Зафиксировать прогноз</button><span role="status">{notice}</span></div>
}
