import {useState} from 'react'
import type {Input} from '@/lib/native-finance/types228'
import type {Extra,finishCalendar} from '@/lib/native-finance/calendar234'
import {localDay} from '@/lib/native-finance/control229'
import {unzip} from '@/lib/native-finance/unzip230'
import {sheet} from '@/lib/native-finance/sheet230'
import {income} from '@/lib/native-finance/income234'
import {formatDriverMoney} from '@/lib/native-finance/money'

const money=(n:number)=>formatDriverMoney(BigInt(n))
type Edits=Record<string,string>
const style='border rounded px-2 py-1 w-36'
export function CalendarInputs({edit,update,base}:{edit:Edits;update:(p:Edits)=>void;base:Input}){
  const [loading,setLoading]=useState(false)
  const on=edit.calendar==='yes'
  const bills:Extra[]=JSON.parse(edit.extra||'[]')
  const today=localDay()
  async function files(list:File[]){
    setLoading(true)
    update({failed:'Проверяем выплаты…',incomes:''})
    try{
      if(list.length>12)throw Error('Выберите до 12 реестров.')
      const stores=Array.from(new Map(base.needs.flatMap(n=>n.parts.map(p=>[JSON.stringify([p.market,p.store]),{market:p.market,store:p.store}] as const))).values())
      const rows=await Promise.all(list.map(async file=>{
        if(file.size>8*1024*1024||!file.name.toLowerCase().endsWith('.xlsx'))throw Error('Нужны XLSX до 8 МБ.')
        return income(sheet(await unzip(await file.arrayBuffer())),stores)
      }))
      const unique=new Map<string,ReturnType<typeof income>[number]>()
      for(const r of rows.flat()){
        const prior=unique.get(r.id)
        if(prior&&(prior.date!==r.date||prior.amount!==r.amount))throw Error('У одной выплаты разные суммы или даты.')
        unique.set(r.id,r)
      }
      update({failed:'',incomes:JSON.stringify([...unique.values()])})
    }catch(e){update({failed:e instanceof Error?e.message:'Проверьте XLSX.',incomes:''})}
    finally{setLoading(false)}
  }
  return <div data-input234 className="border-t pt-2 space-y-2">
    <label className="font-semibold"><input type="checkbox" disabled={loading} checked={on} onChange={e=>update({calendar:e.target.checked?'yes':'no'})}/> Финансовый календарь · 90 дней</label>
    {on&&<fieldset disabled={loading} className="space-y-2">
      <p>Календарь заменяет одиночный платёж и поступление. Введите деньги в наличии после уже проведённых операций. Бюджет закупок остаётся отдельным ограничением.</p>
      <div className="flex flex-wrap gap-3 items-end">
        {[['opening','Деньги сейчас, ₽'],['floor','Резерв, ₽']].map(([key,label])=><label key={key} className="grid">{label}
          <input name={key} className={style} inputMode="decimal" value={edit[key]??''} onChange={e=>update({[key]:e.target.value})}/></label>)}
        <label><input type="checkbox" checked={edit.asof===today} onChange={e=>update({asof:e.target.checked?today:''})}/> Остаток на {today} проверен</label>
      </div>
      <label>Реестры будущих выплат XLSX <input type="file" multiple accept=".xlsx" onChange={e=>{
        const list=Array.from(e.target.files??[]);e.target.value='';if(list.length)void files(list)
      }}/></label>
      <p>Загружайте весь комплект сразу. В расчёте выплат: {JSON.parse(edit.incomes||'[]').length}.
        <button className="decision-tool" onClick={()=>update({failed:'',incomes:''})}>Считать без выплат</button></p>
      {bills.map((b,i)=><div className="flex gap-2 flex-wrap" key={i}>
        {(['name','date','sum'] as const).map(k=><input className={style} aria-label={{name:'Назначение',date:'Дата',sum:'Сумма'}[k]} key={k}
          type={k==='date'?'date':'text'} placeholder={k==='name'?'Назначение':'Сумма, ₽'} value={b[k]}
          onChange={e=>update({extra:JSON.stringify(bills.map((v,j)=>i===j?{...v,[k]:e.target.value}:v))})}/>)}
        <button className="decision-tool" onClick={()=>update({extra:JSON.stringify(bills.filter((_,j)=>i!==j))})}>Убрать</button>
      </div>)}
      <button className="decision-tool" onClick={()=>update({extra:JSON.stringify([...bills,{date:today,name:'',sum:''}])})}>Добавить прочий платёж</button>
    </fieldset>}
  </div>
}
export function CalendarResult({data:c}:{data:NonNullable<ReturnType<typeof finishCalendar>>}){
  return <section data-calendar234 className="border-t pt-3 space-y-2">
    <h3 className="font-semibold text-base">Платёжный календарь · с {c.today}</h3>
    <p>За 90 дней можно направить на закупку сегодня до {money(c.decision.limit)} с учётом ожидаемых поступлений. Резерв: {money(c.floor)}.</p>
    <p><b>План с хранением: {money(c.required)} → {money(c.purchase)}</b>
      {c.decision.short>0&&(' · не хватает '+money(c.decision.short)+(c.decision.date?' · исходный объём по деньгам доступен с '+c.decision.date:' · полного покрытия в пределах 90 дней нет'))}</p>
    <p>Свободные деньги без будущих выплат: <b>{money(c.owner.safe)}</b> · при поступлениях по графику: {money(c.owner.projected)}. Это не прибыль.</p>
    {c.windows[4].date&&<p role="alert">Первый дефицит относительно резерва: {c.windows[4].date} · {money(c.windows[4].first)} · {c.windows[4].labels.join(', ')||'начальный остаток'}</p>}
    <div className="overflow-x-auto"><table className="w-full text-left">
      <thead><tr><th>Дней</th><th>Остаток на конец</th><th>Макс. нехватка до резерва</th><th>Дата максимума</th></tr></thead>
      <tbody>{c.windows.map(w=><tr key={w.horizon}><td>{w.horizon}</td><td>{money(w.end)}</td><td>{money(w.gap)}</td><td>{w.deepest??'—'}</td></tr>)}</tbody>
    </table></div>
    <details><summary className="cursor-pointer">По дням · сначала списания, затем поступления</summary>
      <div className="max-h-80 overflow-auto">{c.days.map(d=><div className="border-t py-1" key={d.date}>
        <b>{d.date}</b> · начало {money(d.start)} · минимум {money(d.low)} · конец {money(d.end)}
        {c.events.filter(e=>e.date===d.date).map(e=><p key={e.id}>{e.label} · {e.kind==='receipt'?'+':'−'}{money(e.amount)}</p>)}
      </div>)}</div>
    </details>
  </section>
}
