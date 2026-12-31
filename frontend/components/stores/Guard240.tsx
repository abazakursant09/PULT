import {useEffect,useState} from 'react'
import {guard,key240,load240,save240} from '@/lib/native-finance/guard240'
import {follow} from '@/lib/native-finance/follow240'
import {remember} from '@/lib/native-finance/journal241'
import {formatDriverMoney as money} from '@/lib/native-finance/money'
import type {Choice} from '@/lib/native-finance/types239'
import type {Saved,Scenario} from '@/lib/native-finance/types240'
import type {Plan} from '@/lib/native-finance/restore239'

const names={price:'Цена за единицу',ads:'Бюджет рекламы',freight:'Доставка за период'}
export function Guard240({shop,row,options}:Pick<Plan,'shop'|'row'>&{options:Choice[]}){
  const {list,preferred,trend}=guard(shop,row,options)
  const key=key240(shop,row)
  const [saved,setSaved]=useState<Saved|null>(null)
  const [note,setNote]=useState('')
  useEffect(()=>{
    if(key)try{setSaved(load240(localStorage.getItem(key)))}
    catch{setNote('Сохранённое решение недоступно.')}
  },[key])
  function record(s:Scenario){
    if(!key)return
    try{
      const plan=save240(shop,row,s)
      if(!remember(localStorage,shop,row,plan))throw Error()
      window.dispatchEvent(new Event('history241'))
      localStorage.setItem(key,JSON.stringify(plan))
      setSaved(plan)
      setNote('Сохранено для сверки. Действие на площадке не выполнялось.')
    }catch{setNote('Не удалось сохранить решение на этом устройстве.')}
  }
  const result=saved?follow(shop,row,saved):null
  return <div className="my-3 space-y-2" data-guard240>
    {saved&&<p data-follow240><b>Контроль решения · {names[saved.kind]} {money(BigInt(saved.target))}</b> · {result||'Нужна следующая сопоставимая выгрузка.'}</p>}
    {note&&<p role="status">{note}</p>}
    {list.length>0&&<>
      <b>{preferred?'При потере одного выкупа выгоднее: '+names[preferred.model.kind]+' '+money(preferred.model.target)+' · '+money(preferred.low,true):'Нет варианта с запасом на потерю одного выкупа.'}</b>
      <p>{trend}</p>
      <p>Изменение вклада относительно текущего результата. Доставка, комиссия и себестоимость зависят от количества; реклама и прочие затраты фиксированы.</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left tabular-nums">
          <thead><tr>{['Вариант',...[-1,0,1].map(n=>(row.item.pair[1].qty+n)+' '+row.item.unit),'Минимум','Запас'].map(v=><th className="py-1 pr-3" key={v}>{v}</th>)}</tr></thead>
          <tbody>{list.map(s=><tr key={s.model.kind}>
            <td className="py-1 pr-3">{names[s.model.kind]} · {money(s.model.target)}</td>
            {[s.low,s.base,s.high].map((v,i)=><td className="pr-3 whitespace-nowrap" key={i}>{money(v,true)}</td>)}
            <td>{s.threshold??'—'}</td><td>{s.lost??'—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <p>Минимум — сколько выкупов сохранят текущий вклад. Запас — сколько можно потерять. Это сценарии, не прогноз.</p>
      {key&&<details><summary className="cursor-pointer">Выбрать вариант для сверки</summary>
        <p>Решения и суммы за оба периода сохранятся в этом браузере без шифрования. Для сверки используем последний выбор за период.</p>
        {list.map(s=><button className="decision-tool mr-2" key={s.model.kind} onClick={()=>record(s)}>{names[s.model.kind]} · {money(s.model.target)}</button>)}
      </details>}
    </>}
  </div>
}
