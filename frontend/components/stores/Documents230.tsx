import {useState,useRef,useEffect} from 'react'
import {audit,type Receipt} from '@/lib/native-finance/audit230'
import {unzip} from '@/lib/native-finance/unzip230'
import {sheet} from '@/lib/native-finance/sheet230'
import {parse} from '@/lib/native-finance/parse230'
import {rubles} from '@/lib/native-finance/conditions228'
import {formatDriverMoney} from '@/lib/native-finance/money'

const money=(n:number)=>formatDriverMoney(BigInt(n))
const reason=(e:unknown)=>e instanceof Error?e.message:'Проверьте документ.'
import {learn,normalize,type Layout} from '@/lib/native-finance/layout231'
const labels=['Артикул','Единица','Количество','Цена','Сумма']
export function Documents230({scope,row,save}:{scope:string;row:Receipt;save:(entry:Receipt)=>boolean}){
  const storage='supplier231:'+JSON.stringify([scope,row.order.name])
  const [pending,setPending]=useState<string[][][]|null>(null)
  const [columns,setColumns]=useState<number[]>([-1,-1,-1,-1,-1])
  const header=(rows:string[][])=>rows.find(r=>r.filter(c=>c.trim()).length>=5)
  function processRows(tables:string[][][],layout?:Layout){
    const reference=number.trim()
    const documents=tables.map(rows=>{
      try{return parse(rows)}catch(e){
        const h=header(rows)
        if(!h||!String(e).includes('обязательные столбцы'))throw e
        const key=storage+':'+JSON.stringify(h)
        const known=layout??JSON.parse(localStorage.getItem(key)||'null')
        if(!known){
          setPending([rows,...tables.filter(t=>t!==rows)])
          throw Error('Не знакомы названия столбцов. Укажите их назначение ниже.')
        }
        return parse(normalize(rows,known))
      }
    })
    const next={...row,reference,documents}
    audit(next)
    if(!save(next))throw Error('Документы не сохранены. Проверьте сообщение над планом.')
    setPending(null)
    if(layout)localStorage.setItem(storage+':'+JSON.stringify(header(tables[0])),JSON.stringify(layout))
    setInfo('Сверка обновлена. Оплата и приёмка не изменились.')
  }
  const {docs,id,checks,balance,rec,quantities,draft}=audit(row)
  const [number,setNumber]=useState(id)
  const [error,setError]=useState('')
  const [info,setInfo]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>setInfo(''),[row.closed,row.received])
  const root=useRef<HTMLDivElement>(null)
  async function load(files:File[]){
    setError('');setInfo('');setBusy(true);setPending(null);setColumns([-1,-1,-1,-1,-1])
    try{
      const reference=number.trim()
      if(!reference)throw Error('Сначала укажите номер из вашего заказа.')
      if(!files.length||files.length>2)throw Error('Выберите один или два файла.')
      const tables=await Promise.all(files.map(async f=>{
        if(!/\.xlsx$/i.test(f.name)||f.size>8*1024*1024)throw Error('Выберите XLSX до 8 МБ.')
        return sheet(await unzip(await f.arrayBuffer()))
      }))
      processRows(tables)
    }catch(e){setError(reason(e))}
    finally{setBusy(false)}
  }
  return <div ref={root} data-docs230 className="border-t mt-3 pt-3 space-y-2">
    <b>Сверка с поставщиком · {row.order.name}</b>
    <p>Укажите номер оформленного заказа и выберите счёт и накладную вместе. Новая загрузка заменяет комплект.</p>
    <div className="flex flex-wrap items-center gap-3">
      <label>Номер заказа <input className="border rounded px-2 py-1 w-32" value={number} disabled={busy||!!id} onChange={e=>setNumber(e.target.value)}/></label>
      <label>Документы XLSX <input type="file" accept=".xlsx" multiple disabled={busy||!number.trim()} onChange={e=>{
        const files=Array.from(e.target.files??[])
        e.target.value=''
        if(files.length)void load(files)
      }}/></label>
    </div>
    {busy&&<p>Сверяем строки…</p>}
    {pending&&<div data-layout231 className="space-y-2">
      <div className="flex flex-wrap gap-2">{labels.map((label,i)=><label key={label} className="grid">{label}
        <select className="rounded border px-1 max-w-40" value={columns[i]} onChange={e=>setColumns(columns.map((v,j)=>i===j?Number(e.target.value):v))}>
          <option value={-1}>Выберите</option>
          {header(pending[0])?.map((v,j)=>v&&<option key={j} value={j}>{v}</option>)}
        </select></label>)}</div>
      <button className="decision-tool" disabled={columns.includes(-1)} onClick={()=>{
        try{processRows(pending,learn(pending[0],row.order.name,columns));setError('')}
        catch(e){setError(reason(e))}
      }}>Проверить и запомнить для поставщика</button>
    </div>}
    {error&&<p role="alert">{error} {docs.length?'Предыдущий комплект сохранён.':''}</p>}
    {info&&<p role="status">{info}</p>}
    {!busy&&!error&&docs.map((d,i)=><div key={d.kind}>
      <b>{d.kind==='note'?'Накладная':'Счёт'} № {d.number} · товар {money(d.total)} · сверх заказа по строкам: {money(checks[i].excess)}</b>
      {checks[i].issues.map((x,k)=>{
        const item=d.items.find(it=>it.row===x.row)
        const expected=row.order.lines.find(l=>l.article===x.article&&l.unit===item?.unit)
        return <p key={k}>{x.row?'Строка '+x.row:'Нет строки'} · {x.article} · {x.message}
          {item&&expected&&' Заказ: '+expected.qty+' × '+money(expected.price)+'; документ: '+item.qty+' × '+money(item.price)}</p>
      })}
      {!checks[i].issues.length&&<p>Строки совпадают с заказом.</p>}
    </div>)}
    {!!docs.length&&!busy&&!error&&<p>Сравниваем товар без доставки и упаковки. Суммы документов не складываются и не подтверждают оплату.</p>}
    {!busy&&!error&&quantities&&!row.closed&&<button className="decision-tool" type="button" onClick={()=>{
      const form=root.current?.parentElement?.querySelector('form[data-delivery229]')
      if(!form)return
      quantities.forEach((q,i)=>{
        const el=form.querySelector<HTMLInputElement>('[name="received'+i+'"]')
        if(el)el.value=String(q)
      })
      setInfo('Количество из накладной подставлено. Проверьте фактическое поступление и нажмите «Сохранить приёмку».')
      form.scrollIntoView({block:'center'})
    }}>Подставить количество из накладной</button>}
    {balance.claim>0&&<form key={JSON.stringify(rec)} className="space-y-2" onSubmit={e=>{
      e.preventDefault()
      try{
        const data=new FormData(e.currentTarget)
        const recovery={refund:rubles(String(data.get('refund'))),replaced:row.received.map((_,i)=>Number(data.get('r'+i)))}
        const next={...row,recovery}
        audit(next)
        setInfo(save(next)?'Возмещение сохранено.':'Не удалось сохранить.')
      }catch(e){setInfo(reason(e))}
    }}>
      <b>По приёмке: {money(balance.claim)} · возмещено {money(balance.credit)} · осталось {money(balance.open)}</b>
      <p>Только фактически полученное, нарастающим итогом. Долг по заказу не меняется.</p>
      <div className="flex flex-wrap gap-3 items-center">
        <label>Возвращено, ₽ <input required name="refund" className="border rounded px-2 w-24" defaultValue={(rec.refund/100).toFixed(2)}/></label>
        {row.order.lines.map((l,i)=><label key={i}>Замена · {l.article} <input required type="number" min={0} name={'r'+i} className="border rounded px-2 w-20" defaultValue={rec.replaced[i]}/></label>)}
        <button className="decision-tool" disabled={busy}>Учесть возмещение</button>
      </div>
    </form>}
    {draft&&!busy&&!error&&<details><summary className="cursor-pointer">Черновик обращения · не отправлен</summary>
      <p className="whitespace-pre-wrap select-text">{draft}</p>
    </details>}
  </div>
}
