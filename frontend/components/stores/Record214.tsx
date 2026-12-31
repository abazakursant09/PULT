import {useState} from 'react'
import {formatDriverMoney} from '@/lib/native-finance/money'

export type Receipt={market:string;store:string;sku:string;batch:string;decision:'move'|'fast';start:string;end:string;deadline:string;forecast:number}
type Offer={snapshot?:Receipt;donor?:string;qty:number;label:string}

function read(key:string){
  try{
    const saved=JSON.parse(localStorage.getItem(key)??'null')
    return typeof saved?.label==='string'&&Number.isSafeInteger(saved?.snapshot?.forecast)?saved:null
  }catch{return null}
}

export function Record214({storageKey,offer}:{storageKey:string;offer?:Offer}){
  const [saved,setSaved]=useState(()=>read(storageKey))
  const [failed,fail]=useState(false)
  function save(){
    if(!offer?.snapshot)return
    try{
      if(localStorage.getItem(storageKey)===null){
        const {snapshot,donor,qty,label}=offer
        localStorage.setItem(storageKey,JSON.stringify({snapshot,donor,qty,label}))
      }
      const value=read(storageKey)
      setSaved(value)
      window.dispatchEvent(new Event('plan215'))
      fail(!value)
    }catch{fail(true)}
  }
  if(saved)return <p data-saved214>План в этом браузере: {saved.label} · {saved.qty} шт. · прогноз {formatDriverMoney(BigInt(saved.snapshot.forecast))}. Статус — в проверке поставок.</p>
  return offer?.snapshot?<div>
    <button type="button" data-save214 className="border rounded-md px-3 py-1" onClick={save}>Сохранить выбранный план в браузере</button>
    {failed&&<p role="alert">Не удалось сохранить план. Проверьте локальное хранилище.</p>}
  </div>:null
}
