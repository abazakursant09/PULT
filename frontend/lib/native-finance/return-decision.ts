import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'
import type {ReturnReasons} from './return-reason-impact'
import {extractMeasurePair,type MeasureLine,type MeasureSnapshot,type ReturnMeasure} from './return-measure'

export type DecisionKind='keep'|'change'|'cancel'
export const decisionLabels={keep:'Оставили меру',change:'Изменили меру',cancel:'Отменили меру'}
export type DecisionInput={kind:DecisionKind;date:string;text:string;minimum:string;tolerance:string}
export type DecisionCost={amount:string;source:string;stopped:boolean}
export type WindowReview={next?:readonly [MeasureSnapshot,MeasureSnapshot];issue?:string;changes?:{old:MeasureSnapshot;next:MeasureSnapshot}[]}
export type ReturnDecision=WindowReview&{prior:ReturnMeasure;input:DecisionInput;firstStart:string;cost?:DecisionCost}
export const returnDecisionTitle='Подтвердилось ли решение по мере'
const z=BigInt(0)
const value=(n:string)=>skuMoneyCents(n)!
const digits=(n:string)=>skuUnitPrice(n)
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const iso=(d:Date)=>d.toISOString().slice(0,10)
const version=(r:MeasureSnapshot)=>r.version.slice(0,12)
const same=(a:MeasureSnapshot,b:MeasureSnapshot)=>a.period===b.period&&a.start===b.start&&a.end===b.end&&
  a.basis===b.basis&&a.sample===b.sample&&a.version===b.version&&value(a.cost)===value(b.cost)&&a.count===b.count

export function firstFullWindow(date:string, weekly:boolean){
  const start=new Date(date)
  if(weekly) start.setUTCDate(start.getUTCDate()+(8-start.getUTCDay())%7)
  else if(start.getUTCDate()!==1) start.setUTCMonth(start.getUTCMonth()+1,1)
  return iso(start)
}

export function lockReturnDecision(prior:ReturnMeasure|undefined,input:DecisionInput):ReturnDecision|undefined{
  if(!prior||prior.issue||prior.after.length!==2||!validDate(input.date)||input.date<=prior.after[1].end||
      !input.text.trim()||digits(input.minimum)===null||digits(input.tolerance)===null) return undefined
  return {prior:structuredClone(prior),input:{...input,text:input.text.trim().slice(0,160)},
    firstStart:firstFullWindow(input.date,prior.base.sample===7)}
}

export function advanceReturnDecision(run:ReturnDecision,reasons?:ReturnReasons):ReturnDecision{
  return reviewWindows(run,reasons,{key:run.prior.action.key,anchor:run.prior.base,firstStart:run.firstStart,
    locked:[run.prior.base,...run.prior.after]})
}

export function reviewWindows<T extends WindowReview>(run:T,reasons:ReturnReasons|undefined,scope:{
  key:string;anchor:MeasureSnapshot;firstStart:string;locked:readonly MeasureSnapshot[]
}):T{
  const batch=extractMeasurePair(reasons,scope.key)
  if(!batch||batch.points[0].basis!==scope.anchor.basis||batch.points[0].sample!==scope.anchor.sample)
    return {...run,issue:'Новый комплект не подтверждает прежние SKU, причину, базу дат и окно наблюдения.'}
  const locked=[...scope.locked,...(run.next??[])]
  const changes=batch.points.flatMap(point=>{
    const old=locked.find(p=>p.period===point.period)
    return old&&!same(old,point)?[{old,next:point}]:[]
  })
  if(changes.length) return {...run,changes,issue:'Исправлен ранее принятый XLSX. Опорные версии не заменяем автоматически; сначала сверьте изменения.'}
  if(run.changes?.some(c=>!batch.points.some(p=>same(c.old,p))))
    return {...run,issue:'Сначала верните подтверждённую версию каждого спорного окна. Другие отчёты не отменяют исправление.'}
  if(batch.points[0].start!==scope.firstStart)
    return {...run,changes:undefined,issue:`Нужны первые два полных окна, начиная с ${scope.firstStart}. Старые или смешанные периоды не считаем.`}
  return {...run,next:run.next??batch.points,issue:undefined,changes:undefined}
}

export function withDecisionCost(run:ReturnDecision|undefined,draft:DecisionCost):ReturnDecision|undefined{
  if(!run) return undefined
  const amount=digits(draft.amount)
  const cost=amount!==null&&draft.source.trim()&&(run.input.kind!=='cancel'||draft.stopped)
    ?{amount:formatDriverMoney(amount),source:draft.source.trim().slice(0,160),stopped:draft.stopped}:undefined
  return {...run,cost}
}

export function decisionView(run:ReturnDecision){
  const {prior,input}=run
  const basis=value(prior.base.cost)
  const old=prior.after.map(p=>value(p.cost))
  const past=old[0]+old[1]
  const rows:MeasureLine[]=prior.after.map((p,i)=>({label:`До решения · окно ${i+1} · ${p.period}`,amount:p.cost,
    role:'Зафиксированная опора',refs:p.refs,detail:`Случаев: ${p.count}. Версия ${version(p)}.`}))
  const observation=run.next?.map(p=>value(p.cost))
  const diffs=observation?.map((cost,i)=>cost-old[i])??[]
  const known=run.next&&!run.issue
  run.next?.forEach((p,i)=>rows.push({label:`После решения · окно ${i+1} · ${p.period}`,amount:p.cost,
    before:prior.after[i].cost,after:p.cost,delta:formatDriverMoney(diffs[i],true),
    role:run.issue?'Ранее подтверждённое окно — итог приостановлен':'Изменение обратной логистики',
    detail:`Случаев: ${p.count}. Версия ${version(p)}.`,refs:p.refs}))
  for(const {old:previous,next} of run.changes??[]) rows.push({label:`Спорное исправление · ${previous.period}`,amount:'',
    detail:`Принято: ${previous.cost} (${version(previous)}); новый XLSX: ${next.cost} (${version(next)}).`,
    role:'Версия не принята',refs:next.refs})
  const feeWas=prior.fee?value(prior.fee.amount):undefined,feeNow=run.cost?value(run.cost.amount):undefined
  const feeDelta=feeWas!==undefined&&feeNow!==undefined?feeNow-feeWas:undefined
  const now=observation?.reduce((a,b)=>a+b,z)
  const logisticsDelta=known?now!-past:undefined
  const netDelta=logisticsDelta!==undefined&&feeDelta!==undefined?logisticsDelta+feeDelta:undefined
  const originalDelta=known?now!-basis*BigInt(2):undefined
  const originalNet=originalDelta!==undefined&&feeNow!==undefined?originalDelta+feeNow:undefined
  const min=digits(input.minimum)!, tolerance=digits(input.tolerance)!
  const exceeds=diffs.some(d=>d>tolerance)
  const recovered=!!known&&observation!.every(v=>basis-v>=min&&basis-v>z)
  let status='Пока не решать'
  if(known&&input.kind==='keep'){
    status=recovered&&!exceeds?((originalNet!==undefined&&originalNet>=z)||(netDelta!==undefined&&netDelta>z)?
      'Результат смешанный':netDelta===undefined?'Решение подтверждается по логистике':'Решение подтверждается'):
      diffs.every(v=>v>tolerance)?'Расходы ухудшились':'Результат смешанный'
  }
  if(known&&input.kind!=='keep'&&netDelta!==undefined){
    status=netDelta>z?'Расходы ухудшились':
      netDelta<z&&-netDelta>=min&&!exceeds?'Решение подтверждается':'Результат смешанный'
  }
  const worst=diffs.reduce((p,d,i)=>d>=diffs[p]?i:p,0)
  const refs=run.next?.[worst]?.refs??[]
  const action=!known?(run.issue??`Загрузите два полных окна, начиная с ${run.firstStart}.`):
    status==='Пока не решать'?'Подтвердите стоимость меры до и после решения; для отмены — прекращение списаний и плату за отмену.':
    status.startsWith('Решение подтверждается')?'Сохраните решение и проверьте следующее закрытое окно.':
    `Сначала проверьте окно ${run.next![worst].period}: ${refs[0]??'строки связанных возвратов'}. Решение продавец принимает сам.`
  if(known){
    rows.push({label:'Обратная логистика за два окна',amount:formatDriverMoney(logisticsDelta!,true),
      before:formatDriverMoney(past),after:formatDriverMoney(now!),delta:formatDriverMoney(logisticsDelta!,true),refs,
      role:'Изменение расходов',detail:'Отрицательная разница означает снижение расходов. Число случаев не равно доле возвратов.'})
    rows.push({label:'Стоимость меры за два окна',amount:feeDelta===undefined?'':formatDriverMoney(feeDelta,true),
      before:prior.fee?.amount,after:run.cost?.amount,delta:feeDelta===undefined?undefined:formatDriverMoney(feeDelta,true),refs:[],
      role:feeDelta===undefined?'Стоимость подтверждена не полностью':'По указанным источникам продавца',
      detail:`До: ${prior.fee?.source??'источник не указан'}. После: ${run.cost?.source??'источник не указан'}.`})
    if(input.kind==='keep') rows.push({label:'Относительно исходной базы без меры',amount:formatDriverMoney(originalDelta!,true),
      before:formatDriverMoney(basis*BigInt(2)),after:formatDriverMoney(now!),delta:formatDriverMoney(originalDelta!,true),refs:prior.base.refs,
      role:'Прежнее снижение отдельно от нового',detail:originalNet===undefined?'Стоимость меры не подтверждена.':
        `После стоимости меры: ${formatDriverMoney(originalNet,true)} к исходной базе.`})
  }
  rows.push({label:'Результат решения',amount:netDelta===undefined?'':formatDriverMoney(netDelta,true),
    before:netDelta===undefined?undefined:formatDriverMoney(past+feeWas!),
    after:netDelta===undefined?undefined:formatDriverMoney(now!+feeNow!),
    delta:netDelta===undefined?undefined:formatDriverMoney(netDelta,true),refs,role:status,action,
    detail:netDelta===undefined?'Общий итог не рассчитан.':'Общие расходы = обратная логистика и стоимость меры. Минус означает снижение расходов.'})
  return {title:returnDecisionTitle,action,note:`${decisionLabels[input.kind]}: ${input.text} (${input.date}). `+
    `Минимум пользы: ${formatDriverMoney(min)}; допустимое ухудшение логистики на окно: ${formatDriverMoney(tolerance)}. `+
    'Изменение расходов не доказывает причинный эффект.',rows}
}
