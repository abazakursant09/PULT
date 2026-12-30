'use client'
import {useState} from 'react'
import {api} from '@/lib/api'
import {formatDriverMoney,skuUnitPrice} from '@/lib/native-finance/money'
import type {Area,Metric,NativeFinancePreview,SavedSummary} from '@/lib/native-finance/types'

const areas:Area[]=['ads','price','stock','returns']
const title={ads:'Реклама',price:'Цены и акции',stock:'Закупки и остатки',returns:'Возвраты'}
const action={ads:'Пересмотреть бюджет кампании',price:'Проверить цену акции',stock:'Изменить объём закупки',returns:'Снизить расходы по причине возврата'}
const missing={ads:'Нужны списания и связанные выкупы после возвратов.',price:'Нужны план, условия акции и реализация SKU с расходами.',stock:'Нужны закрытая партия, поступления и остаток.',returns:'Нужны связанные продажи, возвраты, причина и сторно.'}
const next={ads:'Сверьте стоимость рекламы и связанные выкупы.',price:'Сравните цену и выкупы с порогом акции.',stock:'Проверьте непроданный остаток до следующей закупки.',returns:'Проверьте акты и частоту возвратов по этой причине.'}
const fmt=(n:number,signed=false)=>formatDriverMoney(BigInt(n),signed)
const date=(s:string)=>s.split('/').map(d=>d.split('-').reverse().join('.')).join(' — ')
function detail(k:Area,x:Metric){
  if(k==='ads')return 'Кампания «'+x.key+'». Расход '+fmt(x.spent!)+', выкупов: '+x.count+'. Результат после рекламы и себестоимости: '+fmt(x.value)+'. На рубль рекламы: '+(x.value/x.spent!).toFixed(2).replace('.',',')+' ₽ результата.'
  if(k==='price')return 'SKU '+x.key+' · '+x.promo+'. Цена '+fmt(x.price!)+', выкупов: '+x.count+'. После затрат: '+fmt(x.value)+'. При цене '+fmt(x.offer!)+(x.threshold===null?' нет положительного вклада.':' порог: '+x.threshold+' шт.')
  if(k==='stock')return 'SKU '+x.key+' · '+x.lot+'. Продано: '+x.count+', осталось: '+x.left+' на '+fmt(x.locked!)+'. Поступления минус вложение: '+fmt(x.value)+'. Это денежный поток, не прибыль.'
  return 'SKU '+x.key+' · '+x.reason+'. Случаев: '+x.count+'. Доставка этих позиций с учётом сторно: '+fmt(x.value)+'.'
}
type Props={store:string;rows:SavedSummary[];preview?:NativeFinancePreview;update:(rows:SavedSummary[])=>void}
export function OwnerWatch({store,rows,preview,update}:Props){
  const [values,set]=useState<Partial<Record<Area,string>>>({})
  const [pending,wait]=useState(false),[error,fail]=useState('')
  const head=rows[0]
  const suggestions=head?.pulse?.revision===head?.revision?head?.pulse?.suggestions:undefined
  if(!head||(!head.metrics&&!rows.some(r=>r.goals)&&!preview))return null
  async function submit(k:Area,mode:'start'|'cancel'){
    if(!head.revision||pending)return
    wait(true);fail('')
    try{
      const data=await api.nativeFinancePreview.goal(store,{revision:head.revision,area:k,
        target:mode==='start'?Number(skuUnitPrice(values[k]??'')):0,mode})
      update(data.history)
      set({...values,[k]:''})
    }catch{fail('Не удалось записать цель. Обновите страницу и проверьте последнюю сверку.')}
    finally{wait(false)}
  }
  const tracked=rows.flatMap(row=>areas.filter(k=>row.outcomes?.[k]).map(k=>({row,k,out:row.outcomes![k]!})))
  tracked.sort((a,b)=>('gap' in a.out?a.out.gap:Infinity)-('gap' in b.out?b.out.gap:Infinity))
  const first=tracked[0]
  return <section className="l-owner no-print" id="owner-watch">
    <h3 className="l-serif">Мои решения</h3>
    <p>История магазина · до 8 сверок. Одни продажи могут участвовать в нескольких расчётах. Результаты не складываем и не приписываем изменение только вашему действию.</p>
    {first&&'gap' in first.out&&first.out.gap<0&&<p><b>Сначала проверьте: {title[first.k].toLowerCase()}.</b> До цели не хватило {fmt(-first.out.gap)}. {next[first.k]}</p>}
    {tracked.map(({row,k,out})=><div key={row.revision+k} data-outcome={k}>
      <h4>{title[k]} · {action[k]}</h4>
      <p>Цель: {fmt(row.goals![k]!,true)} · {date(row.periods[1])} {'period' in out?' → '+date(out.period):''}</p>
      {'issue' in out?<p>{out.issue} {missing[k]}</p>:<>
        <p><b>{k==='returns'?'Снижение расходов':k==='stock'?'Изменение потока':'Изменение результата'}: {fmt(out.delta,true)}</b> · к цели: {fmt(out.gap,true)}</p>
        <p>{out.delta<0?'Ухудшение. Не расширяйте изменение.':out.gap<0?'Ниже цели.':'Цель достигнута.'} {next[k]}</p>
        <details><summary>Сравнить показатели</summary><p>Было: {detail(k,row.metrics![k]!)}</p><p>Стало: {detail(k,out.after)}</p></details>
      </>}
      {row===head&&<button type="button" className="l-btn" disabled={pending} onClick={()=>submit(k,'cancel')}>Отменить цель</button>}
    </div>)}
    <details open={!tracked.length}><summary>Последняя сохранённая сверка · {date(head.periods.at(-1)!)}</summary>
      {areas.map(k=><div key={k} data-area={k}><h4>{title[k]}</h4>
        {head.metrics?.[k]?<><p>{detail(k,head.metrics[k]!)}</p>
          {suggestions?.[k]&&head.goals?.[k]===undefined&&<p>Ухудшение подряд: {suggestions[k]!.times}. Чтобы вернуться к предыдущему уровню:{' '}
            <button type="button" className="l-btn" disabled={pending} onClick={()=>set({...values,[k]:(suggestions[k]!.target/100).toFixed(2).replace('.',',')})}>
              Подставить {fmt(suggestions[k]!.target,true)}</button></p>}
          {head.goals?.[k]===undefined&&<><label>Цель: {k==='returns'?'сокращение затрат':k==='stock'?'рост денежного потока':'рост результата'}, ₽ <input inputMode="decimal" value={values[k]??''} onChange={e=>set({...values,[k]:e.target.value})}/></label>{' '}
          <button type="button" className="l-btn" disabled={pending||skuUnitPrice(values[k]??'')===null} onClick={()=>submit(k,'start')}>{action[k]}</button></>}
        </>:<p>{k==='ads'&&head.adSpend!==undefined?'Списание по статье: '+fmt(head.adSpend)+'. Окупаемость не определена. ':''}{missing[k]}</p>}
      </div>)}
    </details>
    {error&&<p role="alert">{error}</p>}
  </section>
}
