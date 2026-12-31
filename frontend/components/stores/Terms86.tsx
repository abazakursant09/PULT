import {useEffect,useState} from 'react'
import {read86,scope86,type Terms86} from '@/lib/native-finance/terms86'
import type {Shop82} from '@/lib/native-finance/economy82'
export function Timing86({shops,name}:{shops:Shop82[];name:(id:string)=>string}){
  const key=scope86(shops)
  const [revision,refresh]=useState(0)
  const [note,tell]=useState('')
  const [saved,set]=useState<Terms86>({})
  useEffect(()=>{try{set(read86(key,localStorage));refresh(x=>x+1)}catch{tell('Нет доступа к памяти браузера.')}},[key])
  const stores=shops.filter(s=>s.native81?.length)
  return <details data-timing86>
    <summary>Сроки по магазинам · сценарий</summary>
    <p className="s61hint">Дни от заказа до поставки и от продажи партии до выплаты. Без обоих сроков магазин исключается. 0 — в тот же день.</p>
    <div key={revision} onChange={()=>tell('Изменения пока не применены.')}>
    {stores.map(s=><div key={s.id} className="flex flex-wrap items-center gap-2 mb-2" data-shop86={s.market}>
      <span className="s61hint w-56">{name(s.id)}</span>
      {['Поставка','Выплата'].map((label,i)=><label key={label}>{label}, дн. <input className="decision-tool w-20" inputMode="numeric"
        name={JSON.stringify([s.id,i])} defaultValue={saved[s.id]?.[i]??''}/></label>)}
    </div>)}
    <button className="decision-tool" type="button" onClick={e=>{
      const data:Terms86=Object.create(null)
      const fields=Array.from(e.currentTarget.parentElement!.querySelectorAll('input'))
      for(const s of stores){
        const pair=[0,1].map(i=>fields.find(x=>x.name===JSON.stringify([s.id,i]))?.value.trim()??'')
        if(pair.every(v=>!v))continue
        if(pair.some(v=>!/^\d{1,3}$/.test(v)||Number(v)>365)){tell('Укажите оба срока от 0 до 365 дней или оставьте оба пустыми.');return}
        data[s.id]=[Number(pair[0]),Number(pair[1])]
      }
      if(!key)return
      try{
        localStorage.setItem('turn86:'+key,JSON.stringify(data))
        set(data);tell('Сценарий сохранён в этом браузере.')
        window.dispatchEvent(new Event('history241'))
        e.currentTarget.closest('details')!.open=false
      }catch{tell('Не удалось сохранить сроки.')}
    }}>Пересчитать оборот</button>
    <span role="status" className="s61hint">{note}</span>
    </div>
  </details>
}
