import {useEffect,useState} from 'react'
import type {ProfitSku,PulseShop} from '@/lib/native-finance/types'
import {audit,review,type Option} from '@/lib/native-finance/director'
import {formatDriverMoney as rub,skuUnitPrice as read} from '@/lib/native-finance/money'

type RecordPrice={id:string;period:string;price:string}
type Plan={id:string;period:string;basis:string;name:string;gain:string;value:string;charge:string;kind?:Option['kind']}
type Book={prices:RecordPrice[];plans:Plan[]}
const id=(item:ProfitSku)=>JSON.stringify([item.sku,item.unit])
const signature=(item:ProfitSku,i:number)=>JSON.stringify([item.direct??false,item.net,item.pair[i]])
const zero=BigInt(0)
export function useLedger(shop:PulseShop,items:ProfitSku[]){
  const [book,replace]=useState<Book>({prices:[],plans:[]})
  const [inputs,set]=useState<Record<number,string[]>>({})
  const [note,message]=useState('')
  const key='profit-v1:'+shop.costScope
  const periods=shop.periods
  useEffect(()=>{
    if(!shop.costScope)return
    try{
      const data:Book=JSON.parse(localStorage.getItem(key)??'{"prices":[],"plans":[]}')
      if(!Array.isArray(data.plans)||!Array.isArray(data.prices)||data.prices.some(r=>typeof r.price!=='string'||read(r.price)===null)||
        data.plans.some(p=>![p.value,p.gain,p.charge].every(n=>typeof n==='string'&&/^-?\d{1,40}$/.test(n))))throw Error()
      const drafts:Record<number,string[]>={}
      let carried=false
      items.forEach((item,i)=>{drafts[i]=periods.map(period=>{
        const found=data.prices.filter(p=>p.id===id(item)&&(p.period===period||p.period.split('/')[1]<period.split('/')[0]))
          .reverse().sort((a,b)=>b.period.localeCompare(a.period))[0]
        if(found&&found.period!==period)carried=true
        return found?.price??''
      })})
      replace(data);set(drafts)
      if(carried)message('Подставлена последняя известная себестоимость. Проверьте её перед расчётом.')
    }catch{message('Не удалось прочитать историю браузера.')}
  },[key,items,periods,shop.costScope])
  function save(plan?:Plan){
    if(!shop.costScope)return
    const prices=book.prices.slice()
    for(const [i,item] of items.entries())for(const [j,period] of periods.entries()){
      if(!item.pair[j].qty)continue
      const price=inputs[i]?.[j]??''
      if(read(price)===null){message('Уточните себестоимость всех продаж перед сохранением.');return}
      const last=prices.slice().reverse().find(p=>p.id===id(item)&&p.period===period)
      if(!last||read(last.price)!==read(price))prices.push({id:id(item),period,price})
    }
    const next={prices,plans:plan?[...book.plans.filter(p=>p.id!==plan.id||p.period!==plan.period),plan]:book.plans}
    try{
      localStorage.setItem(key,JSON.stringify(next));replace(next)
      message(plan?'Решение сохранено до следующего отчёта.':'Цены сохранены в этом браузере.')
      return true
    }catch{message('Не удалось сохранить в браузере.')}
  }
  function restore(prices:RecordPrice[]){
    replace({...book,prices})
    set(Object.fromEntries(items.map((item,i)=>[i,periods.map(period=>
      [...prices].reverse().filter(p=>p.id===id(item)&&(p.period===period||p.period.split('/')[1]<period.split('/')[0]))
        .sort((a,b)=>b.period.localeCompare(a.period))[0]?.price??'')])))
    message('При отсутствии цены периода использована последняя предыдущая. Проверьте перед расчётом.')
  }
  return {inputs,set,book,save,note,periods,restore,enabled:!!shop.costScope}
}
type Ledger=ReturnType<typeof useLedger>
export function History({ledger:l}:{ledger:Ledger}){
  return <div className="text-sm space-y-1">
    <p>Себестоимость необязательна. Сохранение на этом устройстве без шифрования. Не используйте на общем компьютере.</p>
    {l.enabled&&<button className="underline" onClick={()=>l.save()}>Сохранить цены в браузере</button>}
    <p role="status">{l.note}</p>
    {!!l.book.plans.length&&<details><summary>Принятые решения по товарам</summary>
      {l.book.plans.slice().reverse().map((p,i)=><p key={i}>{p.period} · {p.id.replace(/^\["|"\]$/g,'').replace('","',' · ')} · {p.name} · план {rub(p.gain,true)}</p>)}
    </details>}
    {!!l.book.prices.length&&<details><summary className="cursor-pointer">История себестоимости</summary>
      {l.book.prices.slice().reverse().map((p,i)=><p key={i}>{p.period.split('/').map(d=>d.split('-').reverse().join('.')).join(' – ')} · {p.id.replace(/^\["|"\]$/g,'').replace('","',' · ')} · {rub(read(p.price)!)}</p>)}</details>}
  </div>
}

export function Decision({ledger:l,item,before,after}:{ledger:Ledger;item:ProfitSku;before:bigint;after:bigint}){
  const [raw,set]=useState(['','','',''])
  const [extra,delivery,ads,charge]=raw.map(read)
  const p=item.pair[1]
  const choices:[string,bigint][]=[]
  if(charge!==null){
    if(extra!==null&&p.qty)choices.push(['Повысить поступление за единицу',extra*BigInt(p.qty)-charge])
    if(delivery!==null&&delivery<=BigInt(p.delivery))choices.push(['Снизить расходы на доставку',delivery-charge])
    if(ads!==null&&ads<=BigInt(p.ads))choices.push(['Сократить рекламу',ads-charge])
  }
  const invalid=raw.some(v=>v.trim()!==''&&read(v)===null)||(delivery!==null&&delivery>BigInt(p.delivery))||(ads!==null&&ads>BigInt(p.ads))
  const best=invalid?undefined:choices.sort((a,b)=>a[1]>b[1]?-1:a[1]<b[1]?1:0)[0]
  const prev=l.book.plans.find(v=>v.id===id(item)&&v.period===l.periods[0])
  const actual=prev&&prev.basis===signature(item,0)&&BigInt(prev.value)===before?after-before-BigInt(prev.charge):null
  const auto=review({item,before,after,ready:true,factors:{}})?.best
  const measured=prev?.kind&&actual!==null?audit(prev.kind,item):null
  return <>
    {auto&&l.enabled&&<button className="underline" onClick={()=>l.save({id:id(item),period:l.periods[1],basis:signature(item,1),name:auto.title,gain:String(auto.gain),value:String(after),charge:'0',kind:auto.kind})}>
      Запомнить прогноз для {item.sku} · {rub(auto.gain,true)} и цены</button>}
    {prev?.kind&&<p>{measured===null?'Нет сопоставимой статьи или изменились объём и база.':
      'По статье: план '+rub(prev.gain,true)+' · факт '+rub(measured,true)+' · ошибка '+rub(measured-BigInt(prev.gain),true)+'. Не складывайте с изменением вклада.'}</p>}
    {prev&&<p className="font-semibold">{prev.name} · {actual===null?'База изменилась, сравнение остановлено.':
      'План '+rub(prev.gain,true)+' · изменение после затрат '+rub(actual,true)+' · отклонение '+rub(actual-BigInt(prev.gain),true)+'. Это сравнение периодов, не доказательство причины.'}</p>}
    {after<zero&&<details><summary className="cursor-pointer">Сравнить варианты выхода из убытка</summary>
      <p>При прежнем объёме. Введите достижимые изменения в рублях. Пустой вариант не участвует. Экономия не может превышать расход.</p>
      <div className="flex flex-wrap gap-3">{['Добавка после комиссии за единицу','Экономия доставки за период','Экономия рекламы за период','Разовые затраты на любой вариант'].map((title,i)=>
        <label key={title}>{title} <input className="w-20 rounded border bg-transparent px-1" autoComplete="off" inputMode="decimal" value={raw[i]} onChange={e=>{const next=[...raw];next[i]=e.target.value;set(next)}}/></label>)}</div>
      {invalid?<p>Уточните суммы и предел экономии по статьям.</p>:!best?<p>Укажите вариант и затраты, включая явный ноль.</p>:best[1]<=zero?<p>Нет положительного эффекта.</p>:<>
        <p>Лучший из введённых: {best[0]} · {rub(best[1],true)}. Итог по SKU {rub(after+best[1])}.</p>
        {l.enabled&&<button className="underline" onClick={()=>l.save({id:id(item),period:l.periods[1],basis:signature(item,1),name:best[0],gain:String(best[1]),value:String(after),charge:String(charge)})}>Сохранить решение и цены</button>}
      </>}
    </details>}
  </>
}
