'use client'

import {useEffect, useRef, useState} from 'react'
import {api,nativeIntakeDocumentReview} from '@/lib/api'
import {financePreviewCsv, previewSections} from '@/lib/native-finance/reconciliation-csv'
import {financePreviewPriority} from '@/lib/native-finance/priority'
import {priorityStatusText} from '@/lib/native-finance/reconciliation-status'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {supplySections} from '@/lib/native-finance/owner-plan'
import type {NativeFinancePreview as Preview,NativeIntakeDocumentReview} from '@/lib/native-finance/types'

export default function NativeFinancePreview({storeId}: {storeId:string}) {
  const [available,setAvailable] = useState<{store:string;enabled:boolean;needsBinding:boolean;bindingHint?:string;intakeRequired?:boolean}>()
  const [files,setFiles] = useState<File[]>([])
  const [dates,setDates] = useState(['','','',''])
  const [loaded,setResult] = useState<{store:string;data:Preview;revision:number}>()
  const result=loaded?.store===storeId?loaded:undefined
  const [error,setError] = useState('')
  const [refusal,setRefusal] = useState<{store:string;review:NativeIntakeDocumentReview}>()
  const [pending,setPending] = useState(false)
  const generation = useRef(0)
  const activeRequest = useRef<number|null>(null)
  const input = useRef<HTMLInputElement>(null)
  const strict=available?.store===storeId&&available.intakeRequired===true
  const readyDates=Boolean(dates[0]&&dates[1]&&(Boolean(dates[2])===Boolean(dates[3])))
  const expected=readyDates?[
    dates[0]+'/'+dates[1],...(dates[2]?[dates[2]+'/'+dates[3]]:[])
  ].join(','):undefined


  function changeDate(index:number,value:string) {
    generation.current++
    activeRequest.current=null
    setPending(false)
    setResult(undefined)
    setError('')
    setRefusal(undefined)
    setDates(old=>old.map((d,i)=>i===index?value:d))
  }

  function clear() {
    generation.current++
    activeRequest.current = null
    setFiles([])
    setDates(['','','',''])
    setResult(undefined)
    setError('')
    setRefusal(undefined)
    setPending(false)
    if(input.current) input.current.value = ''
  }

  useEffect(()=>{
    let active = true
    clear()
    setAvailable(undefined)
    void api.nativeFinancePreview.availability(storeId).then(value=>{
      if(active) setAvailable({...value,store:storeId})
    }).catch(()=>{})
    window.addEventListener('pagehide',clear)
    return ()=>{
      active=false
      generation.current++
      activeRequest.current = null
      window.removeEventListener('pagehide',clear)
    }
  },[storeId])

  async function analyze() {
    if(activeRequest.current !== null || !files.length || strict&&!expected) return
    const request = ++generation.current
    activeRequest.current = request
    setPending(true)
    setError('')
    setRefusal(undefined)
    setResult(undefined)
    try {
      const value = await api.nativeFinancePreview.analyze(storeId,files,strict?expected:undefined)
      if(request === generation.current) {
        setResult({store:storeId,data:value,revision:request})
      }
    } catch (e) {
      if(request === generation.current) {
        const message = e instanceof Error ? e.message : 'Не удалось сверить отчёты.'
        const review=nativeIntakeDocumentReview(e)
        if(review) setRefusal({store:storeId,review})
        setError(/too many requests|\b429\b/i.test(message)
          ? 'Слишком много сверок подряд. Подождите минуту и попробуйте снова.' : message)
      }
    } finally {
      if(activeRequest.current === request) {
        activeRequest.current = null
        setPending(false)
      }
    }
  }

  function download() {
    if(!result) return
    const url = URL.createObjectURL(new Blob([financePreviewCsv(result.data)],{type:'text/csv;charset=utf-8'}))
    const link = document.createElement('a')
    link.href=url
    link.download='pult-xlsx-preview.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30_000)
  }


  const first = result ? financePreviewPriority(result.data) : null
  const documentReview=result?.data.documentReview??(refusal?.store===storeId?refusal.review:undefined)

  if(!available?.enabled||available.store!==storeId) return null
  return <section aria-label="Предпросмотр финансовых отчётов XLSX">
    <hr className="l-rule" />
    <h2 className="l-serif">Что съедает прибыль</h2>
    <p className="l-dim">Загрузите исходные XLSX выбранного магазина. Это сверка, а не импорт: она не меняет данные магазина.</p>
    {available.needsBinding ? <p role="status">Для сверки нужен подтверждённый ID магазина. {available.bindingHint ?? 'Без него не сопоставляем отчёты.'}</p> : <>
      <label className="l-dim">Отчёты XLSX{' '}
        <input ref={input} type="file" accept=".xlsx" multiple onChange={event=>{
          const chosen=Array.from(event.currentTarget.files ?? [])
          generation.current++
          activeRequest.current = null
          setPending(false)
          setResult(undefined)
          setError('')
          setRefusal(undefined)
          if(chosen.length>12||chosen.some(file=>file.size>10*1024*1024)||
            chosen.reduce((total,file)=>total+file.size,0)>20*1024*1024) {
            setFiles([])
            event.currentTarget.value=''
            setError('Выберите до 12 файлов, до 10 МБ каждый и до 20 МБ вместе.')
          } else setFiles(chosen)
        }} />
      </label>{' '}
      {strict&&<fieldset>
        <legend>Периоды исходных отчётов</legend>
        <p>Укажите период отчёта, а не даты отдельных продаж. Пульт проверит его в самом XLSX.</p>
        {['Начало первого периода','Конец первого периода','Начало второго периода (необязательно)','Конец второго периода (необязательно)'].map((label,i)=>
          <label key={label}>{label} <input type="date" value={dates[i]} onChange={event=>changeDate(i,event.currentTarget.value)}/></label>)}
      </fieldset>}
      <button className="l-btn" type="button" disabled={!files.length||pending||strict&&!readyDates} onClick={()=>void analyze()}>Сверить XLSX</button>
      {pending&&<p role="status">Сверяем отчёты…</p>}
      {error&&<p role="alert">{error}</p>}
      {documentReview&&<section aria-label="Статус каждого XLSX">
        <h3>Статус каждого XLSX</h3>
        <p data-testid="intake-calculation">{documentReview.calculation}</p>
        <ul>{documentReview.documents.map(d=><li key={d.index} data-intake-file={d.index} data-intake-status={d.status}>
          <strong>{files[d.index-1]?.name??('Файл № '+d.index)}</strong>
          {' — '}{({accepted:'Принят',checked:'Проверен, комплект на HOLD',hold:'HOLD',duplicate:'Повтор'})[d.status]}.
          {!!d.periods.length&&<> Период: {d.periods.map(p=>p.replace('/',' — ')).join('; ')}.</>}
          {' '}{d.note}
        </li>)}</ul>
      </section>}
      {result?.data.intake&&<p role="status" data-testid="native-intake-ok">
        Магазин и периоды подтверждены по исходным XLSX: {result.data.intake.periods.map(p=>p.replace('/',' — ')).join('; ')}.
        {' '}Уникальных файлов: {result.data.intake.files}.
        {result.data.intake.reviewedFiles!==undefined&&<> По локальному подтверждению выгрузки: {result.data.intake.reviewedFiles}.</>}</p>}
      {!!files.length&&<button className="l-btn" type="button" onClick={clear}>Очистить предпросмотр</button>}
      {result&&<>
        <div data-owner="decision" className="l-owner">
        {first&&<aside aria-label="Первое действие">
          <h3 className="l-serif">Начните с этого</h3>
          <p className="l-dim">{priorityStatusText[first.status]}{first.period ? ` · ${first.period}` : ''}</p>
          <p><b>{first.label}</b>{first.amount ? ` · ${first.amount}` : ''}</p>
          <p>{first.action}</p>
          <p className="l-dim"><b>Как проверить результат:</b> {first.measure}</p>
          {!!first.refs.length&&<details><summary>Основание первого действия</summary>
            <ul>{first.refs.map((ref,index)=><li key={index}>{ref}</li>)}</ul>
          </details>}
        </aside>}
        <div className="l-owner-tools"><button className="l-btn" type="button" onClick={download}>Скачать сверку CSV</button>
        <button className="l-btn" type="button" onClick={()=>window.print()}>Печать страницы / PDF</button>
        </div></div>
        <SupplyLedger data={result.data}/>
        {previewSections(result.data).filter(s=>!['owner-supply','owner-queue'].includes(s.key)).map(section=><article style={{margin:'1.2rem 0'}} key={section.key} aria-label={section.title}>
          <h3 className="l-serif">{section.title}</h3>
          {section.period&&<p className="l-caps l-muted">{section.period}</p>}
          {section.note&&<p className="l-dim">{section.note}</p>}
          {section.action&&<p><b>Что проверить первым:</b> {section.action}</p>}
          {section.lines.map((line,i)=><div key={line.label+':'+i}>
            <p><b>{line.label}</b>{line.amount ? ': '+line.amount : ''}. {line.role ? `${line.role}. ` : ''}{line.detail}</p>
            {!!line.refs.length&&<details><summary>Строки XLSX</summary><ul>
              {line.refs.map((ref,index)=><li key={index}>{ref}</li>)}
            </ul></details>}
          </div>)}
        </article>)}
      </>}
    </>}
  </section>
}

function SupplyLedger({data}:{data:Preview}){
  const plan=data.ownerPlan
  const sections=supplySections(data)
  const supply=sections.find(s=>s.key==='owner-supply')
  const queue=sections.find(s=>s.key==='owner-queue')
  if(!plan||'hold' in plan||!supply||!queue)return null
  return <section data-owner="budget" className="l-owner">
    <div className="l-caps l-muted">{(['wb','ozon','ym'] as const).filter(m=>plan.rows.some(r=>r.market===m))
      .map(m=>({wb:'WB',ozon:'Ozon',ym:'Яндекс Маркет'})[m]).join(' · ')} / {plan.asOf.split('-').reverse().join('.')}</div>
    <h3 className="l-serif">{supply.title}</h3>
    <div className="l-owner-values">
      {Object.entries({'Бюджет':plan.budget,'Вложить':BigInt(plan.budget)-BigInt(plan.free)-BigInt(plan.reserve),
        'Резерв':plan.reserve,'Свободно':plan.free,'Вклад при продаже':plan.effect}).map(([label,value])=>
        <div key={label}><div className="l-caps l-muted">{label}</div><b className="l-num">{rub(value)}</b></div>)}
    </div>
    <h4>Что проверить перед закупкой</h4>
    <p>{queue.action}</p>
    {supply.lines.map(line=>{
      const risk=queue.lines.find(q=>q.label===line.label)
      return <div className="l-owner-row" key={line.label}>
        <div><b>{line.label}</b><p className="l-dim">{line.detail}</p></div>
        <div><strong className="l-num">{line.amount}</strong><p>{risk?.amount}</p></div>
        <details><summary>Основание решения</summary>{risk?.detail} {line.refs.join('; ')}</details>
      </div>
    })}
    <p className="l-dim">Риск показан при повторении максимальной ошибки прогноза. Вклад рассчитан для полной продажи партии, это не фактическая прибыль.</p>
  </section>
}
