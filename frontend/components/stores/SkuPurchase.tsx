'use client'
import React,{useState} from 'react'
import {skuBasisRows,quoteSkuCost} from '@/lib/native-finance/sku-basis'
import {formatDriverMoney} from '@/lib/native-finance/money'
import type {NativeFinancePreview} from '@/lib/native-finance/types'

type Draft={price:string;unit:string;pack:string;stock:string;inbound:string;target:string}
const empty:Draft={price:'',unit:'шт.',pack:'1',stock:'',inbound:'',target:''}
function count(s:string){
 return /^\d{1,8}$/.test(s)?Number(s):null
}
function cents(s:string){
 return /^\d{1,12}([,.]\d{1,2})?$/.test(s)?BigInt(s.split(/[,.]/)[0])*100n+BigInt((s.split(/[,.]/)[1]||'').padEnd(2,'0')):null
}
export function SkuPurchase({view}:{view:NativeFinancePreview}){
 const sku=skuBasisRows(view.skuBasis)
 const [extra,setExtra]=useState<Map<string,Draft>>(new Map())
 const [cash,setCash]=useState(''),[reserve,setReserve]=useState('')
 const funds=cents(cash),floor=cents(reserve)
 let total=0n,complete=true,planned=false
 const cards=sku.map(row=>{
  const item=extra.get(row.sku)||empty
  const bind=(field:keyof Draft)=>({value:item[field],onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>
   setExtra(new Map(extra).set(row.sku,{...item,[field]:e.target.value}))})
  const cost=quoteSkuCost(row,item.price,item.pack)
  const price=cents(item.price),pack=count(item.pack),stock=count(item.stock),incoming=count(item.inbound),target=count(item.target)
  const needed=stock!==null&&incoming!==null&&target!==null?Math.max(0,target-stock-incoming):null
  const spend=needed!==null&&price!==null&&pack!==null&&pack>0&&pack<=999999?price*BigInt(pack)*BigInt(needed):null
  if(item.target||item.stock||item.inbound){
   planned=true
   if(spend===null)complete=false
   else total+=spend
  }
  return <details key={row.sku} open={sku.length===1}>
   <summary>SKU {row.sku} · {row.realization}</summary>
   <div className="fields">
    <label>Единица цены<select {...bind('unit')}><option>шт.</option><option>пара</option><option>комплект</option></select></label>
    <label>Себестоимость, ₽<input inputMode="decimal" {...bind('price')}/></label>
    <label>Единиц в SKU<input inputMode="numeric" {...bind('pack')}/></label>
   </div>
   <p>{!item.price?'Укажите свою цену, чтобы учесть затраты на товар.':cost?'Себестоимость выкупов: '+cost.amount+'. '+(cost.contribution?'После расходов площадки и себестоимости: '+cost.contribution+' до налогов.':'Нужна полная разбивка расходов по SKU для расчёта вклада.'):row.costBlocked||'Проверьте цену, состав упаковки и количество выкупов.'}</p>
   <div className="fields">{([['stock','В наличии'],['inbound','Подтверждено в пути'],['target','Целевой запас']] as const).map(([field,title])=>
    <label key={field}>{title}, SKU<input {...bind(field)} inputMode="numeric"/></label>)}</div>
   <p>{spend!==null?'До цели: '+needed+' ед. SKU · '+formatDriverMoney(spend):'Для закупки нужны цена, состав, остаток, приход и цель. Если прихода нет, введите 0.'}</p>
  </details>
 })
 if(!cards.length)return null
 return <section id="costs" className="l-owner no-print"><h3 className="l-serif">Моя себестоимость и закупка</h3>
  <p>По желанию. Данные не сохраняются и не попадут в CSV и печать. Для выкупов указывайте фактическую себестоимость в отчётном периоде. Для закупки считаем, что она не изменилась.</p>
  {cards}
  <div className="fields"><label>Бюджет магазина, ₽<input value={cash} onChange={e=>setCash(e.target.value)}/></label>
  <label>Неприкосновенный резерв, ₽<input value={reserve} onChange={e=>setReserve(e.target.value)}/></label></div>
  <p aria-live="polite">{!planned||!complete?'Заполните выбранные позиции для общего расчёта.':funds===null||floor===null||floor>funds?'Проверьте бюджет и резерв.':'Товар без доставки: '+formatDriverMoney(total)+' · '+(funds-floor>=total?'Останется сверх резерва: '+formatDriverMoney(funds-floor-total):'Не хватает: '+formatDriverMoney(total+floor-funds))}</p>
 </section>
}
