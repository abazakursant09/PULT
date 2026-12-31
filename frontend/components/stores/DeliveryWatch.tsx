'use client'
import {useState} from 'react'
import {api} from '@/lib/api'
import {formatDriverMoney,skuUnitPrice} from '@/lib/native-finance/money'
import type {NativeFinancePreview,SavedSummary} from '@/lib/native-finance/types'

const actions={warehouse:'Сменить склад',pack:'Изменить упаковку',route:'Изменить маршрут доставки'}
const money=(n:number,signed=false)=>formatDriverMoney(BigInt(n),signed)
const date=(s:string)=>s.split('/').map(d=>d.split('-').reverse().join('.')).join(' — ')
type Props={store:string;rows:SavedSummary[];preview?:NativeFinancePreview;busy:boolean;update:(rows:SavedSummary[])=>void}
export function DeliveryWatch({rows,preview,store,busy,update}:Props){
  const [kind,pick]=useState('warehouse'),[sku,select]=useState('')
  const [cost,spend]=useState(''),[target,aim]=useState(''),[actual,paid]=useState<Record<string,string>>({})
  const [pending,wait]=useState(false),[error,fail]=useState('')
  const current=preview?.historyRevision
  const head=rows[0]
  const benchmark=head?.pulse?.revision===head?.revision?head?.pulse?.lines.find(l=>l.key==='delivery')?.benchmark:undefined
  const price=skuUnitPrice(cost),goal=skuUnitPrice(target)
  const open=rows.filter(s=>s.decision)
  const create=!!current&&!!head&&current===head.revision&&head.eligible&&!head.decision
  const proof=preview?.skuLogistics
  const choices=create&&proof&&!proof.unmatched&&proof.period&&[head.periods[1],head.periods[1].slice(0,7)].includes(proof.period)?
    proof.rows.filter(r=>r.status!=='partial'&&r.refs.length&&r.operations):[]
  async function send(row:SavedSummary,action:string){
    if(!row.revision||pending||busy)return
    wait(true);fail('')
    const confirm=action==='confirm',fact=skuUnitPrice(actual[row.revision]??'')
    try {
      const result=await api.nativeFinancePreview.decision(store,{revision:row.revision,kind:action,
        sku:confirm?'':sku,target:confirm?0:Number(goal),cost:Number(confirm?fact:price),
        observation:confirm?row.result!.observation:''})
      update(result.history)
      spend('');aim('');paid({});select('')
    } catch(e){fail(e instanceof Error?e.message:'Решение не сохранено. Повторите позже.')}
    finally{wait(false)}
  }
  if(!open.length&&!current)return null
  return <section className="l-owner no-print" id="delivery-watch">
    <h3 className="l-serif">Проверка решения по доставке</h3>
    {open.map(row=>{
      const plan=row.decision!, r=row.result
      const key=row.revision!,fact=skuUnitPrice(actual[key]??'')
      return <div key={row.revision} className="l-owner-row" data-watch={row.revision}>
        <div><h4>{actions[plan.kind]} · {plan.sku?'SKU '+plan.sku:'весь магазин'}</h4>
        <p>База: {date(row.periods[1])}. Цель после затрат: {money(plan.target,true)}. Бюджет: {money(plan.cost)}.</p>
        {row.days&&<p>Сравниваем первые {row.days} дн. каждого периода, не весь месяц.</p>}
        {row.hold&&<><p>{row.hold}</p><p>Следующий период: {date(row.due!)}.</p></>}
        {r&&<><p>{date(r.period)} · Доставка: {money(r.before)} → {money(r.after)}</p>
          <p>Разница до затрат: {money(r.gross,true)}. Изменение расходов не доказывает влияние решения.</p>
          {r.net!==undefined?<><p>Затраты: {money(plan.actual!)}. После затрат: <b>{money(r.net,true)}</b>. Отклонение от цели: {money(r.gap!,true)}.</p>
            <strong>{r.net<=0?'Не расширяйте тест. Сверьте перевозку, приёмку и возвраты.':r.gap!<0?'Цель не достигнута. Проверьте стоимость одной доставки и затраты на изменение.':'Цель достигнута. Сравните выкупы и возвраты до расширения на другие товары.'}</strong></>:
            <><p>Подтвердите выполнение и укажите фактические расходы вне XLSX. Уже списанное площадкой повторно не учитывайте.</p>
            <label>Фактические затраты, ₽ <input inputMode="decimal" value={actual[key]??''} onChange={e=>paid({...actual,[key]:e.target.value})}/></label>
            <button type="button" className="l-btn" disabled={busy||pending||fact===null} onClick={()=>send(row,'confirm')}>Подтвердить выполнение и затраты</button></>}
        </>}
        {plan.actual===undefined&&<button type="button" className="l-btn" disabled={busy||pending} onClick={()=>send(row,'cancel')}>Отменить решение</button>}
        </div></div>
    })}
    {create?<details><summary>Зафиксировать новое решение</summary>
      <p>База: {date(head.periods[1])}. Сравниваем только одинаковые интервалы. Цель — экономия после затрат, не прибыль.</p>
      {benchmark!==undefined&&!sku&&<p>Возврат к прежней сумме доставки: {money(benchmark)} до дополнительных затрат. Это ориентир, не прогноз.{' '}
        <button type="button" className="l-btn" disabled={price===null||price>BigInt(benchmark)}
          onClick={()=>aim(((benchmark-Number(price))/100).toFixed(2).replace('.',','))}>Подставить цель за вычетом плановых затрат</button></p>}
      <label>Действие <select value={kind} onChange={e=>pick(e.target.value)}>{Object.entries(actions).map(([v,k])=><option key={v} value={v}>{k}</option>)}</select></label>
      <label>Область <select value={sku} onChange={e=>select(e.target.value)}><option value="">Весь магазин</option>{choices.map(r=><option key={r.sku} value={r.sku}>SKU {r.sku}</option>)}</select></label>
      {!choices.length&&<p>Для отдельного SKU нужны подтверждённые операции доставки и возвратов по товару.</p>}
      <p><label>Цель после затрат, ₽ <input inputMode="decimal" value={target} onChange={e=>aim(e.target.value)}/></label>{' '}
      <label>Плановые затраты, ₽ <input inputMode="decimal" value={cost} onChange={e=>spend(e.target.value)}/></label></p>
      <p>Решение, выбранный SKU и суммы сохранятся вместе со сводкой.</p>
      <button type="button" className="l-btn" disabled={busy||pending||price===null||goal===null} onClick={()=>send(head,kind)}>Сохранить решение</button>
    </details>:current&&!head?.eligible&&<p>Нужны два периода с подтверждёнными суммами доставки.</p>}
    {error&&<p role="alert">{error}</p>}
  </section>
}
