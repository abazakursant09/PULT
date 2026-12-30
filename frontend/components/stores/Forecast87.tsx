import {useState} from 'react'
import {freeze87,type Card87} from '@/lib/native-finance/forecast87'
import {read85,key85} from '@/lib/native-finance/plan85'
import {budget85} from '@/lib/native-finance/budget85'
import {supplier87} from '@/lib/native-finance/supplier87'
import {calendar87} from '@/lib/native-finance/calendar87'
import type {Shop82} from '@/lib/native-finance/economy82'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'

export function Forecast87({card,cards,shop,shops}:{card:Card87;cards:Card87[];shop:Shop82;shops:Shop82[]}){
  const [msg,tell]=useState(''),[result,show]=useState('')
  const d=card.draft87
  function evaluate(form:HTMLElement){
    if(!d||d.stock==null||!d.cost)return 'Нужны остаток и закупочная цена.'
    if(d.cap==null)return 'Закупка отложена: для лимита нужны положительный вклад и три сопоставимые сверки.'
    if(BigInt(d.unit)<=0n)return 'Нет положительного вклада. Не увеличивайте закупку.'
    const budget=read85(key85(shops),window.localStorage)
    if(!budget)return 'Укажите деньги и резервы в разделе «Общий лимит закупок».'
    const {available,reserve}=budget85(budget)
    if(!available)return 'Нет свободных денег после резервов.'
    const inputs=Array.from(form.querySelectorAll('input'))
    const [min,pack,production,transit,delay]=inputs.slice(0,5).map(x=>/^\d{1,6}$/.test(x.value)?Number(x.value):NaN)
    if(!min||!pack)return 'Нужны положительные минимум и кратность.'
    const cost=BigInt(d.cost)
    const order=supplier87({min,pack,production,transit,stock:d.stock,demand:d.qty,days:d.days,cost,cash:available})
    if(typeof order==='string')return order
    if(d.cap!=null&&order.qty>d.cap)return 'Заказ превышает лимит по ошибкам прогноза: '+d.cap+' шт. Проверьте спрос и минимальную партию.'
    const receipt=(cost+BigInt(d.unit))*BigInt(order.sales)
    const cal=calendar87({asOf:d.start,target:d.target,arrivalDays:production+transit,spend:order.spend,
      receipt,cash:budget.cash,reserved:reserve,payout:inputs[5].value,delay,confirmed:inputs[6].checked})
    const line='Заказ: '+order.qty+' шт. на '+rub(order.spend)+'. Продажи с остатком: '+order.sales+' шт. Вклад: '+rub(BigInt(order.sales)*BigInt(d.unit))+'. '+order.note
    if(typeof cal==='string')return cal
    return line+' '+cal.note+' Плановое поступление после переменных расходов — оценка, не факт выплаты.'
  }
  return <div className="space-y-2 mt-3" data-forecast87>
    <button className="decision-tool" type="button" onClick={()=>{
      try{
        const n=freeze87(shop,cards,localStorage)
        tell('Зафиксировано SKU: '+n+'. Загрузите следующий месяц для сверки.')
      }catch(e){tell(e instanceof Error&&e.message==='locked'?'Прогноз уже зафиксирован. Перезапись отключена.':'Нет рассчитанных товаров или недоступна память браузера.')}
    }}>Зафиксировать прогноз магазина</button>
    <p role="status" className="s61hint">{msg||'Повторная загрузка не меняет сохранённый план. Если исходный месяц исправлен, сравнение будет приостановлено.'}</p>
    {d&&<details onChange={()=>show('')}>
      <summary>Проверить партию и выплату</summary>
      <p className="s61hint">Проверка одного SKU на весь свободный лимит. Не меняет общий план или прогноз спроса.</p>
      <div className="flex flex-wrap gap-2">
        {['Минимум, шт.','Кратность, шт.','Производство, дн.','Доставка, дн.','Задержка выплаты, дн.'].map(x=>
          <label key={x}>{x} <input aria-label={x} className="decision-tool w-20" inputMode="numeric"/></label>)}
        <label>Выплата по графику <input type="date" className="decision-tool"/></label>
        <label><input type="checkbox"/> Дата подтверждена графиком</label>
      </div>
      <button type="button" className="decision-tool" onClick={e=>{
        try{show(evaluate(e.currentTarget.parentElement!))}catch{show('Проверьте доступ к сохранённому бюджету.')}}
      }>Проверить условия</button>
      <p data-result87>{result}</p>
    </details>}
  </div>
}
