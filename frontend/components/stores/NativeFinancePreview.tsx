'use client'

import {useEffect, useRef, useState} from 'react'
import {ConfirmStore586} from './ConfirmStore586'
import {ReportChecks} from './ReportChecks'
import {Statement} from './AccrualStatement'
import {DeliveryWatch} from './DeliveryWatch'
import {OwnerWatch} from './OwnerWatch'
import NativeFinanceProductResult from './NativeFinanceProductResult'
import {SkuPurchase} from './SkuPurchase'
import {skuBasisRows} from '@/lib/native-finance/sku-basis'
import {financePreviewCsv, previewSections, sourceRows} from '@/lib/native-finance/reconciliation-csv'
import {formatDriverMoney as rub} from '@/lib/native-finance/money'
import {inspect72,type Route72} from '@/lib/native-finance/route72'
import {supplySections} from '@/lib/native-finance/owner-plan'
import NativeFinanceCampaignContribution from './NativeFinanceCampaignContribution'
import {api,nativeIntakeDocumentReview} from '@/lib/api'
import {financePreviewPriority} from '@/lib/native-finance/priority'
import {priorityStatusText} from '@/lib/native-finance/reconciliation-status'
import {captureLogistics,compareLogistics,type UploadComparison} from '@/lib/native-finance/upload-comparison'
import {captureSkuLogistics,compareSkuLogistics,type SkuLogisticsWindow} from '@/lib/native-finance/sku-logistics-change'
import type {NativeFinancePreview as Preview,NativeIntakeDocumentReview} from '@/lib/native-finance/types'
import {reasonKey,returnImpact,type ReturnAction} from '@/lib/native-finance/return-reason-impact'
import {advanceReturnMeasure,lockReturnMeasure,withMeasureFee,type ReturnMeasure} from '@/lib/native-finance/return-measure'
import {advanceReturnDecision,decisionLabels,lockReturnDecision,withDecisionCost,type DecisionCost,type DecisionInput,type ReturnDecision} from '@/lib/native-finance/return-decision'
import {advanceReturnWatch,lockReturnWatch,withWatchCost,type ReturnWatch,type WatchInput} from '@/lib/native-finance/return-watch'
import {advanceReturnReview,lockReturnReview,withReviewCost,type ReturnReview} from '@/lib/native-finance/return-review'
import {advanceReturnRecovery,lockReturnRecovery,withRecoveryCost,type ReturnRecovery} from '@/lib/native-finance/return-recovery'

export default function NativeFinancePreview({storeId}: {storeId:string}) {
  const [available,setAvailable] = useState<{store:string;enabled:boolean;market?:string;externalStoreId?:string;needsBinding:boolean;bindingHint?:string;intakeRequired?:boolean;history?:Preview['history'];historyUnavailable?:boolean}>()
  const [save,setSave]=useState(false)
  const [files,setFiles] = useState<File[]>([])
  const [route,setRoute] = useState<Route72>()
  const [confirmed,setConfirmed] = useState(false)
  const scan = useRef(0)
  const routed = !!route && !route.blocked && (route.automatic || confirmed) && available?.store===storeId
  const [dates,setDates] = useState(['','','',''])
  const [loaded,setResult] = useState<{store:string;data:Preview;revision:number;comparison?:UploadComparison}>()
  const result=loaded?.store===storeId?loaded:undefined
  const [error,setError] = useState('')
  const [refusal,setRefusal] = useState<{store:string;review:NativeIntakeDocumentReview}>()
  const [pending,setPending] = useState(false)
  const [action,setAction] = useState<ReturnAction>({key:'',date:'',text:''})
  const [savedMeasure,setSavedMeasure] = useState<{store:string;value:ReturnMeasure}>()
  const [minimum,setMinimum] = useState('')
  const [feeDraft,setFeeDraft] = useState({amount:'',source:''})
  const [decisionDraft,setDecisionDraft]=useState<DecisionInput>({kind:'keep',date:'',text:'',minimum:'',tolerance:''})
  const [savedDecision,setSavedDecision]=useState<{store:string;value:ReturnDecision}>()
  const [decisionCost,setDecisionCost]=useState<DecisionCost>({amount:'',source:'',stopped:false})
  const [watchDraft,setWatchDraft]=useState<WatchInput>({date:'',text:'',tolerance:'',minimum:''})
  const [savedWatch,setSavedWatch]=useState<{store:string;value:ReturnWatch}>()
  const [watchCost,setWatchCost]=useState<DecisionCost>({amount:'',source:'',stopped:false})
  const [savedReview,setSavedReview]=useState<{store:string;value:ReturnReview}>()
  const [reviewTolerance,setReviewTolerance]=useState('')
  const [reviewCost,setReviewCost]=useState<DecisionCost>({amount:'',source:'',stopped:false})
  const [savedRecovery,setSavedRecovery]=useState<{store:string;value:ReturnRecovery}>()
  const [recoveryCost,setRecoveryCost]=useState<DecisionCost>({amount:'',source:'',stopped:false})
  const localMeasure=savedMeasure?.store===storeId?savedMeasure.value:undefined
  const localDecision=savedDecision?.store===storeId?savedDecision.value:undefined
  const localWatch=savedWatch?.store===storeId?savedWatch.value:undefined
  const localReview=savedReview?.store===storeId?savedReview.value:undefined
  const localRecovery=savedRecovery?.store===storeId?savedRecovery.value:undefined
  const generation = useRef(0)
  const activeRequest = useRef<number|null>(null)
  const input = useRef<HTMLInputElement>(null)
  const baseline = useRef<{store:string;value:NonNullable<ReturnType<typeof captureLogistics>>}|null>(null)
  const skuBaseline = useRef<{store:string;value:SkuLogisticsWindow}|null>(null)
  const strict=available?.store===storeId&&available.intakeRequired===true
  const readyDates=Boolean(dates[0]&&dates[1]&&(Boolean(dates[2])===Boolean(dates[3])))
  const expected=readyDates?[
    dates[0]+'/'+dates[1],...(dates[2]?[dates[2]+'/'+dates[3]]:[])
  ].join(','):available?.market&&dates.every(d=>!d)?'auto':undefined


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
    scan.current++
    setRoute(undefined)
    setConfirmed(false)
    generation.current++
    activeRequest.current = null
    baseline.current = null
    setSave(false)
    skuBaseline.current = null
    setFiles([])
    setDates(['','','',''])
    setResult(undefined)
    setError('')
    setRefusal(undefined)
    setPending(false)
    setAction({key:'',date:'',text:''})
    setSavedMeasure(undefined)
    setMinimum('')
    setFeeDraft({amount:'',source:''})
    setSavedDecision(undefined)
    setDecisionDraft({kind:'keep',date:'',text:'',minimum:'',tolerance:''})
    setDecisionCost({amount:'',source:'',stopped:false})
    setSavedWatch(undefined)
    setWatchDraft({date:'',text:'',tolerance:'',minimum:''})
    setWatchCost({amount:'',source:'',stopped:false})
    setSavedReview(undefined)
    setReviewTolerance('')
    setReviewCost({amount:'',source:'',stopped:false})
    setSavedRecovery(undefined)
    setRecoveryCost({amount:'',source:'',stopped:false})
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
      scan.current++
      generation.current++
      activeRequest.current = null
      window.removeEventListener('pagehide',clear)
    }
  },[storeId])

  async function analyze() {
    if(!routed || activeRequest.current !== null || !files.length || strict&&!expected) return
    const request = ++generation.current
    activeRequest.current = request
    setPending(true)
    setError('')
    setRefusal(undefined)
    setResult(undefined)
    try {
      const value = save&&strict ? await api.nativeFinancePreview.analyze(storeId,files,expected,true)
        : await api.nativeFinancePreview.analyze(storeId,files,strict?expected:undefined)
      if(request === generation.current) {
        setSave(false)
        if(value.history) setAvailable(old=>old?.store===storeId?{...old,history:value.history}:old)
        const current=captureLogistics(value)
        const previous=baseline.current?.store===storeId?baseline.current.value:null
        const comparison=previous?compareLogistics(previous,current):undefined
        if(current) baseline.current={store:storeId,value:current}
        const skuCurrent=value.intake?.market?captureSkuLogistics(value,value.intake.market):null
        const skuPrevious=skuBaseline.current?.store===storeId?skuBaseline.current.value:null
        const skuLogisticsChange=skuPrevious?compareSkuLogistics(skuPrevious,skuCurrent):undefined
        skuBaseline.current=skuCurrent?{store:storeId,value:skuCurrent}:null
        if(localRecovery) setSavedRecovery(old=>old?.store===storeId?{store:storeId,value:advanceReturnRecovery(old.value,value.returnTrend?.reasons)}:old)
        else if(localReview) setSavedReview(old=>old?.store===storeId?{store:storeId,value:advanceReturnReview(old.value,value.returnTrend?.reasons)}:old)
        else if(localWatch) setSavedWatch(old=>old?.store===storeId?{store:storeId,value:advanceReturnWatch(old.value,value.returnTrend?.reasons)}:old)
        else if(localDecision) setSavedDecision(old=>old?.store===storeId?{store:storeId,value:advanceReturnDecision(old.value,value.returnTrend?.reasons)}:old)
        else setSavedMeasure(old=>old?.store===storeId?{store:storeId,value:advanceReturnMeasure(old.value,value.returnTrend?.reasons)}:old)
        setResult({store:storeId,data:{...value,skuLogisticsChange},revision:request,comparison})
      }
    } catch (e) {
      if(request === generation.current) {
        skuBaseline.current=null
        const message = e instanceof Error && e.message.trim() ? e.message : 'Не удалось сверить отчёты.'
        const review=nativeIntakeDocumentReview(e)
        if(review) setRefusal({store:storeId,review})
        if(localRecovery) setSavedRecovery(old=>old?.store===storeId?{store:storeId,value:advanceReturnRecovery(old.value)}:old)
        else if(localReview) setSavedReview(old=>old?.store===storeId?{store:storeId,value:advanceReturnReview(old.value)}:old)
        else if(localWatch) setSavedWatch(old=>old?.store===storeId?{store:storeId,value:advanceReturnWatch(old.value)}:old)
        else if(localDecision) setSavedDecision(old=>old?.store===storeId?{store:storeId,value:advanceReturnDecision(old.value)}:old)
        else setSavedMeasure(old=>old?.store===storeId?{store:storeId,value:advanceReturnMeasure(old.value)}:old)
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

  const reasons = result?.data.returnTrend?.reasons
  const effect = localMeasure?undefined:returnImpact(reasons,action)
  const measure=withMeasureFee(localMeasure,feeDraft.amount,feeDraft.source)
  const lock=localMeasure?undefined:lockReturnMeasure(reasons,action,minimum)
  const decision=withDecisionCost(localDecision,decisionCost)
  const startDecision=localDecision?undefined:lockReturnDecision(measure,decisionDraft)
  const watch=withWatchCost(localWatch,watchCost)
  const startWatch=localWatch?undefined:lockReturnWatch(decision,watchDraft)
  const review=withReviewCost(localReview,reviewCost)
  const startReview=localReview?undefined:lockReturnReview(watch,reviewTolerance)
  const recovery=withRecoveryCost(localRecovery,recoveryCost)
  const startRecovery=localRecovery?undefined:lockReturnRecovery(review)
  const documentReview=result?.data.documentReview??(refusal?.store===storeId?refusal.review:undefined)

  if(!available?.enabled||available.store!==storeId) return null
  return <section aria-label="Предпросмотр финансовых отчётов XLSX">
    <hr className="l-rule" />
    <h2 className="l-serif">Что съедает прибыль</h2>
    {available.needsBinding ? <div data-binding74="required">
      <h3>Сначала подтвердите ID магазина</h3>
      <p>Чтобы не смешать отчёты разных магазинов, подтвердите привязку перед загрузкой XLSX.</p>
      <ConfirmStore586 key={storeId} storeId={storeId} onReady={value=>setAvailable({...value,store:storeId})}/>
      <details><summary>Как получить код, если его нет?</summary>
      <ol>
        <li>Откройте кабинет продавца на площадке, выберите нужный магазин и найдите его ID в сведениях о магазине. Если ID не виден, уточните его у поддержки площадки.</li>
        <li>{available.bindingHint || 'Обратитесь в поддержку Пульта для проверки и настройки ID магазина.'} Укажите площадку, название магазина в Пульте и ID из кабинета продавца. Пароли и ключи не нужны.</li>
        <li>После проверки введите полученный код выше. Если магазин уже привязан, обновите страницу.</li>
      </ol>
      <p className="l-dim">ID из отчёта можно сверить с уже подтверждённым ID, но нельзя использовать для привязки.</p>
      </details>
      <a href="/dashboard/stores">Выбрать другой магазин</a>
    </div> : <>
    <p className="l-dim">Загрузите исходные XLSX выбранного магазина. Это сверка, а не импорт: она не меняет данные магазина.</p>
    <p className="l-dim">Чтобы проверить решение после выхода, сохраните сверку двух периодов и укажите цель по доставке. Без сохранения сравнение доступно только в этой вкладке.</p>
      {available.historyUnavailable&&<p role="status">История временно недоступна. Сверка работает без сохранения.</p>}
      {strict&&available.history&&<OwnerWatch key={'owner:'+storeId+':'+(result?.revision??'idle')} store={storeId}
        rows={available.history} preview={result?.data}
        update={history=>setAvailable(old=>old?.store===storeId?{...old,history}:old)}/>}
      {strict&&available.history&&<DeliveryWatch key={storeId+':'+(result?.revision??'idle')} store={storeId}
        rows={available.history} preview={result?.data} busy={pending}
        update={history=>setAvailable(old=>old?.store===storeId?{...old,history}:old)}/>}
      {!!available.history?.length&&<details className="l-owner no-print">
        <summary>Сохранённые сверки магазина · {available.history.length}</summary>
        {available.history.map((s,i)=><div key={i}>
          <h4>{s.periods.map(p=>p.split('/').map(d=>d.split('-').reverse().join('.')).join(' — ')).join(' · ')} · {s.files} XLSX</h4>
          <p>Сохранено {s.saved} UTC. Историческая сводка, не текущие начисления.</p>
          {s.totals&&s.comparable?<><p>Сопоставимые дни: {s.comparable.join(' → ')}</p>
            {s.totals.map(([a,b,d],j)=><p key={j}>{j?'Начисления':'Логистика'}: {a} → {b} ({d})</p>)}</>:
            s.delivery?<p>Логистика · {s.basis}: {s.delivery.join(' → ')}</p>:<p>Сохранён состав периодов. Нет единого итога доставки.</p>}
        </div>)}
      </details>}
      {strict&&available.history&&<p className="no-print"><label><input type="checkbox" checked={save} disabled={pending}
        onChange={e=>setSave(e.target.checked)}/> Сохранить сводку этой сверки после выхода</label>
        <br/>До 8 сверок с решениями и 52 периодов динамики. Храним суммы, ссылки на строки, SKU, кампании, партии и причины возвратов при наличии. Без XLSX и введённой себестоимости.</p>}
      {result?.data.historyUnavailable&&<p role="status">Сводка не сохранена. Расчёт доступен в этой вкладке.</p>}
      <label className="l-upload-label">Отчёты XLSX{' '}
        <input ref={input} type="file" accept=".xlsx" multiple onChange={event=>{
          const chosen=Array.from(event.currentTarget.files ?? [])
          const ticket=++scan.current
          setRoute(undefined)
          setConfirmed(false)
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
          } else {
            setFiles(chosen)
            if(chosen.length) void inspect72(chosen,available.market,available.externalStoreId).then(value=>{
              if(ticket===scan.current) setRoute(value)
            }).catch(()=>{
              if(ticket===scan.current) setError('Не удалось проверить комплект. Выберите файлы заново.')
            })
          }
        }} />
      </label>{' '}
      {!!files.length&&!route&&!error&&<p role="status">Проверяем площадку и ID в браузере…</p>}
      {route&&<fieldset>
        <legend>Куда отправить отчёты</legend>
        <ul>{route.files.map((text,i)=><li key={i}>{files[i]?.name} — {text}</li>)}</ul>
        <p role={route.blocked?'alert':'status'} data-auto73={route.automatic?'true':undefined}>{route.message}</p>
        {!route.blocked&&!route.automatic&&<label><input data-confirm72 type="checkbox" checked={confirmed} disabled={pending}
          onChange={e=>setConfirmed(e.currentTarget.checked)}/> Проверил: все файлы относятся к открытому магазину.</label>}
        {route.blocked&&<a href="/dashboard/stores">Выбрать другой магазин</a>}
      </fieldset>}
      {strict&&<fieldset className="l-upload-dates">
        <legend>Периоды исходных отчётов</legend>
        {available.market&&<p><b>{({wildberries:'WB · сводка реализации и детализации с теми же номерами за неделю.',ozon:'Ozon · отчёт по начислениям за каждый месяц. Реализация отдельно не подтверждает расходы.',yandex:'Яндекс Маркет · «По заказам», «По платежам», «По стоимости услуг» с фильтром одного магазина за месяц.'} as Record<string,string>)[available.market]}</b></p>}
        <p>{available.market?'Оставьте даты пустыми: Пульт определит один или два закрытых периода из XLSX. Для сравнения загрузите два соседних периода. Введите даты только для дополнительной проверки.':'Укажите период отчёта, а не даты отдельных продаж. Пульт проверит его в самом XLSX.'}</p>
        <div>{['Начало первого периода','Конец первого периода','Начало второго периода (необязательно)','Конец второго периода (необязательно)'].map((label,i)=>
          <label key={label}>{label} <input type="date" value={dates[i]} onChange={event=>changeDate(i,event.currentTarget.value)}/></label>)}</div>
      </fieldset>}
      <button className="l-btn" type="button" disabled={!routed||!files.length||pending||strict&&!expected} onClick={()=>void analyze()}>Сверить XLSX</button>
      {pending&&<p role="status">Сверяем отчёты…</p>}
      {error&&<p role="alert">{error}</p>}
      {error&&localMeasure&&<p role="status">Пока не решать: новый комплект отклонён. База и ранее сверенные окна остаются в этой вкладке.</p>}
      {documentReview&&<section aria-label="Статус каждого XLSX">
        <h3>Статус каждого XLSX</h3>
        <p data-testid="intake-calculation">{documentReview.calculation}</p>
        {result?.data.intake&&<p>{result.data.intake.periods.length===1?'Для динамики добавьте предыдущий закрытый период этого магазина.':result.data.history?.length?'Сводка сохранена. На главной проверьте динамику и доступные расчёты по товарам.':'Чтобы вернуться к результату после выхода, сохраните сводку при сверке.'}</p>}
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
      {result&&<OwnerReport key={result.revision} data={result.data} previous={result.comparison}
        extra={[effect,localDecision?undefined:measure,localWatch?undefined:decision,localReview?undefined:watch,localRecovery?undefined:review,recovery]}>
        {!localMeasure&&reasons?.rows.some(row=>row.known)&&<fieldset>
          <legend>Действие продавца по причинам возврата</legend>
          <p className="l-dim">Заметка остаётся в этой вкладке. Для сравнения укажите дату начала второго периода.</p>
          <label>SKU и причина{' '}
            <select value={action.key} onChange={event=>setAction({...action,key:event.target.value})}>
              <option value="">Выберите SKU и причину</option>
              {reasons.rows.filter(row=>row.known).map(row=><option key={reasonKey(row)} value={reasonKey(row)}>{row.sku} · {row.reason}</option>)}
            </select>
          </label>{' '}
          <label>Дата действия{' '}<input type="date" value={action.date} onChange={event=>setAction({...action,date:event.target.value})}/></label>{' '}
          <label>Что изменили{' '}<input type="text" maxLength={160} value={action.text} onChange={event=>setAction({...action,text:event.target.value})}/></label>
          <label>Порог снижения на окно, ₽{' '}<input type="text" inputMode="decimal" value={minimum} onChange={event=>setMinimum(event.target.value)}/></label>{' '}
          <button className="l-btn" type="button" disabled={!lock} onClick={()=>lock&&setSavedMeasure({store:storeId,value:lock})}>
            Зафиксировать базу и первое окно
          </button>
          <p className="l-dim">Затем загрузите пару: первое и второе окна после меры. Решение появится после совпадения общего окна.</p>
        </fieldset>}
        {localMeasure&&!localDecision&&<fieldset>
          <legend>Стоимость меры за оба окна</legend>
          <p className="l-dim">Необязательно. Укажите общую стоимость и источник; неизвестную стоимость не считаем нулём.</p>
          <label>Стоимость меры, ₽{' '}<input type="text" inputMode="decimal" value={feeDraft.amount} onChange={event=>setFeeDraft({...feeDraft,amount:event.target.value})}/></label>{' '}
          <label>Источник стоимости{' '}<input type="text" maxLength={160} value={feeDraft.source} onChange={event=>setFeeDraft({...feeDraft,source:event.target.value})}/></label>{' '}
          <button className="l-btn" type="button" onClick={()=>{setSavedMeasure(undefined);setFeeDraft({amount:'',source:''})}}>
            Сбросить локальную проверку меры
          </button>
        </fieldset>}
        {measure?.after.length===2&&!measure.issue&&!localDecision&&<fieldset>
          <legend>Проверить принятое решение</legend>
          <p className="l-dim">Зафиксируйте, что сделали на самом деле, и пороги до загрузки двух новых полных окон. Пульт ничего не меняет на площадке.</p>
          <label>Фактическое решение{' '}<select value={decisionDraft.kind} onChange={event=>setDecisionDraft({...decisionDraft,kind:event.target.value as DecisionInput['kind']})}>
            {Object.entries(decisionLabels).map(([v,label])=><option key={v} value={v}>{label}</option>)}
          </select></label>{' '}
          <label>Дата вступления решения в силу{' '}<input type="date" value={decisionDraft.date} onChange={e=>setDecisionDraft({...decisionDraft,date:e.target.value})}/></label>{' '}
          <label>Что решили сделать{' '}<input maxLength={160} value={decisionDraft.text} onChange={e=>setDecisionDraft({...decisionDraft,text:e.target.value})}/></label>{' '}
          <label>Минимум пользы, ₽{' '}<input inputMode="decimal" value={decisionDraft.minimum} onChange={e=>setDecisionDraft({...decisionDraft,minimum:e.target.value})}/></label>{' '}
          <label>Допустимый рост на окно, ₽{' '}<input inputMode="decimal" value={decisionDraft.tolerance} onChange={e=>setDecisionDraft({...decisionDraft,tolerance:e.target.value})}/></label>{' '}
          <button type="button" className="l-btn" disabled={!startDecision} onClick={()=>startDecision&&setSavedDecision({store:storeId,value:startDecision})}>
            Зафиксировать решение и прежние окна
          </button>
        </fieldset>}
        {localDecision&&!localWatch&&<fieldset>
          <legend>Расходы на меру после решения</legend>
          <p className="l-dim">Стоимость за оба новых окна, включая переходные расходы или плату за отмену, если они были.</p>
          <label>Стоимость после решения, ₽{' '}<input inputMode="decimal" value={decisionCost.amount} onChange={e=>setDecisionCost({...decisionCost,amount:e.target.value})}/></label>{' '}
          <label>Источник стоимости после решения{' '}<input maxLength={160} value={decisionCost.source} onChange={e=>setDecisionCost({...decisionCost,source:e.target.value})}/></label>{' '}
          {localDecision.input.kind==='cancel'&&<label><input type="checkbox" checked={decisionCost.stopped}
            onChange={e=>setDecisionCost({...decisionCost,stopped:e.target.checked})}/> Прекращение списаний подтверждено</label>}
        </fieldset>}
        {decision?.next&&!decision.issue&&!localWatch&&<fieldset>
          <legend>Продолжить контроль возвратов</legend>
          <p className="l-dim">Заморозьте исходную базу и последний результат перед загрузкой двух новых окон.</p>
          {decision.input.kind==='change'&&<>
            <label>Дата точечной доработки{' '}<input type="date" value={watchDraft.date} onChange={e=>setWatchDraft({...watchDraft,date:e.target.value})}/></label>{' '}
            <label>Что точечно доработали{' '}<input maxLength={160} value={watchDraft.text} onChange={e=>setWatchDraft({...watchDraft,text:e.target.value})}/></label>{' '}
          </>}
          <label>Допуск к прошлому результату, ₽{' '}<input inputMode="decimal" value={watchDraft.tolerance} onChange={e=>setWatchDraft({...watchDraft,tolerance:e.target.value})}/></label>{' '}
          <label>Минимальный выигрыш в новом цикле, ₽{' '}<input inputMode="decimal" value={watchDraft.minimum} onChange={e=>setWatchDraft({...watchDraft,minimum:e.target.value})}/></label>{' '}
          <button type="button" className="l-btn" disabled={!startWatch} onClick={()=>startWatch&&setSavedWatch({store:storeId,value:startWatch})}>
            Зафиксировать базу и прошлый результат
          </button>
        </fieldset>}
        {localWatch&&!localReview&&<fieldset>
          <legend>Стоимость за два новых окна</legend>
          <label>Стоимость в новом цикле, ₽{' '}<input inputMode="decimal" value={watchCost.amount} onChange={e=>setWatchCost({...watchCost,amount:e.target.value})}/></label>{' '}
          <label>Источник стоимости нового цикла{' '}<input maxLength={160} value={watchCost.source} onChange={e=>setWatchCost({...watchCost,source:e.target.value})}/></label>{' '}
          {localWatch.previous.input.kind==='cancel'&&<label><input type="checkbox" checked={watchCost.stopped}
            onChange={e=>setWatchCost({...watchCost,stopped:e.target.checked})}/> В новых окнах прекращение списаний подтверждено</label>}
        </fieldset>}
        {watch?.next&&!watch.issue&&!localReview&&<fieldset>
          <legend>Разобрать разницу и проверить ещё два окна</legend>
          <p className="l-dim">Сохраняем исходную базу и последний результат отдельно. Сначала задайте допуск, затем загрузите новые окна.</p>
          <label>Допуск к последней проверке, ₽{' '}<input inputMode="decimal" value={reviewTolerance} onChange={e=>setReviewTolerance(e.target.value)}/></label>{' '}
          <button type="button" className="l-btn" disabled={!startReview} onClick={()=>startReview&&setSavedReview({store:storeId,value:startReview})}>
            Зафиксировать последнюю проверку
          </button>
        </fieldset>}
        {localReview&&!localRecovery&&<fieldset>
          <legend>Стоимость за два окна повторной проверки</legend>
          <label>Стоимость при повторной проверке, ₽{' '}<input inputMode="decimal" value={reviewCost.amount} onChange={e=>setReviewCost({...reviewCost,amount:e.target.value})}/></label>{' '}
          <label>Источник стоимости повторной проверки{' '}<input maxLength={160} value={reviewCost.source} onChange={e=>setReviewCost({...reviewCost,source:e.target.value})}/></label>{' '}
          {localReview.previous.previous.input.kind==='cancel'&&<label><input type="checkbox" checked={reviewCost.stopped}
            onChange={e=>setReviewCost({...reviewCost,stopped:e.target.checked})}/> В повторной проверке прекращение списаний подтверждено</label>}
        </fieldset>}
        {startRecovery&&<button type="button" className="l-btn" onClick={()=>setSavedRecovery({store:storeId,value:startRecovery})}>
          Зафиксировать цель возврата экономии
        </button>}
        {localRecovery&&<fieldset>
          <legend>Стоимость за два окна контроля возврата</legend>
          <label>Стоимость при проверке возврата, ₽{' '}<input inputMode="decimal" value={recoveryCost.amount} onChange={e=>setRecoveryCost({...recoveryCost,amount:e.target.value})}/></label>{' '}
          <label>Источник стоимости при проверке возврата{' '}<input maxLength={160} value={recoveryCost.source} onChange={e=>setRecoveryCost({...recoveryCost,source:e.target.value})}/></label>{' '}
          {localRecovery.previous.previous.previous.input.kind==='cancel'&&<label><input type="checkbox" checked={recoveryCost.stopped}
            onChange={e=>setRecoveryCost({...recoveryCost,stopped:e.target.checked})}/> В контроле возврата прекращение списаний подтверждено</label>}
        </fieldset>}

      </OwnerReport>}
    </>}
  </section>
}

type Details=Parameters<typeof previewSections> extends [unknown,...infer D] ? D : never
export function OwnerReport({data,previous,extra=[],children}:{data:Preview;previous?:UploadComparison;extra?:Details;children?:React.ReactNode}){
  const result={data}
  function download() {
    if(!result) return
    const url = URL.createObjectURL(new Blob([financePreviewCsv(result.data,previous,...extra)],{type:'text/csv;charset=utf-8'}))
    const link = document.createElement('a')
    link.href=url
    link.download='pult-xlsx-preview.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30_000)
  }


  const first = financePreviewPriority(data)
  const sources=sourceRows(data)
  const sections=previewSections(data,...extra)
  const hasSku=skuBasisRows(data.skuBasis).length>0
  const links=[
    ...(data.intake&&data.comparison?[['statement','Сравнение периодов']]:[]),
    ...(data.intake&&data.comparison?.breakdown?[['weeks','По неделям'],['families','По группам']]:[]),
    ...(sources.length?[['source','Товары и возвраты']]:[]),
    ...(hasSku?[['costs','Себестоимость и закупка']]:[]),
    ...(data.ownerPlan?[['supply-plan','Поставки']]:[]),
    ...(data.skuPromoAllocation?[['promo-allocation','План акций']]:[]),
    ...['margin','impact','capital','history'].flatMap((key,i)=>{
      const section=sections.find(s=>s.key.startsWith('pilot-'+key))
      return section?[[section.key,['Вклад в результат','Расходы и акции','Оборотные средства','История'][i]]]:[]
    }),
  ]
  return <>

        <div data-owner="decision" className="l-owner">
        {data.intake?.market&&<div className="l-caps">
          {({wildberries:'Wildberries',ozon:'Ozon',yandex:'Яндекс Маркет'} as Record<string,string>)[data.intake.market]}
          {' · '}{data.intake.periods.map(p=>p.split('/').map(d=>d.split('-').reverse().join('.')).join(' — ')).join(' / ')}
        </div>}
        {links.length>0&&<nav aria-label="Разделы расчёта" className="l-owner-tools">
          {links.map(([key,title])=><button type="button" className="l-btn" key={key}
            onClick={()=>document.getElementById(key)?.scrollIntoView()}>{title}</button>)}
        </nav>}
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
        <ReportChecks shop={data} tab={5}/>
        <div className="l-owner-tools"><button className="l-btn" type="button" onClick={download}>Скачать сверку CSV</button>
        <button className="l-btn" type="button" onClick={()=>window.print()}>Печать страницы / PDF</button>
        </div></div>
        {previous&&<article className="l-owner" style={{margin:'1.2rem 0'}} aria-label="После новой загрузки">
          <h3 className="l-serif">После новой загрузки</h3>
          <p><b>{previous.label}</b> · {previous.status}</p>
          {previous.before&&<p>{previous.before} → {previous.after} ({previous.delta})</p>}
          {previous.period&&<p className="l-dim">{previous.period.replaceAll('/',' — ')}</p>}
          <p className="l-dim">{previous.explanation}</p>
          {previous.perOperation&&<p>{previous.perOperation}</p>}
          {!!previous.refs.length&&<details><summary>Строки XLSX для сравнения</summary>
            <ul>{previous.refs.map(ref=><li key={ref}>{ref}</li>)}</ul></details>}
        </article>}
        {children}
        {!!data.campaignContribution?.length&&<NativeFinanceCampaignContribution rows={data.campaignContribution}/>}
        {data.intake&&data.comparison&&<Statement c={data.comparison}/>}
        {sources.length>0&&<div id="source" className="l-owner" data-section="source">
          <NativeFinanceProductResult result={data}/>
        </div>}
        {hasSku&&<SkuPurchase view={data}/>}
        <div id="supply-plan"><SupplyLedger data={result.data}/></div>
        {sections.filter(s=>!['owner-supply','owner-queue'].includes(s.key)).map(section=><article id={section.key} className="l-owner" data-section={section.key} style={{margin:'1.2rem 0'}} key={section.key} aria-label={section.title}>
          <h3 className="l-serif">{section.title}</h3>
          {section.period&&<p className="l-caps l-muted">{section.period}</p>}
          {section.note&&<p className="l-dim">{section.note}</p>}
          {section.action&&<p><b>Что проверить первым:</b> {section.action}</p>}
          {section.lines.map((line,i)=><div key={line.label+':'+i}>
            <p><b>{line.label}</b>{line.amount ? ': '+line.amount : ''}. {line.role ? `${line.role}. ` : ''}{line.detail}</p>
            {line.action&&line.action!==section.action&&<p>{line.action}</p>}
            {!!line.refs.length&&<details><summary>{section.key.startsWith('pilot-')?'Основание расчёта':'Строки XLSX'}</summary><ul>
              {Array.from(new Set(line.refs)).map((ref,index)=><li key={index}>{ref}</li>)}
            </ul></details>}
          </div>)}
        </article>)}
  </>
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
