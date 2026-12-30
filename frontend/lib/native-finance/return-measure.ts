import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'
import {reasonKey,type ReturnAction,type ReturnReasons} from './return-reason-impact'

export type MeasureSnapshot={period:string;start:string;end:string;basis:string;sample:number;version:string;cost:string;count:number;refs:string[];
  debits?:string;credits?:string;debitRefs?:string[];creditRefs?:string[]}
type Snapshot=MeasureSnapshot
type FeeNote={amount:string;source:string}
export type ReturnMeasure={action:ReturnAction;label:string;horizon:number;min:string;base:Snapshot;after:Snapshot[];
  issue?:string;corrections?:{old:Snapshot;next:Snapshot}[];fee?:FeeNote}
export type MeasureLine={label:string;amount:string;before?:string;after?:string;delta?:string;detail:string;refs:string[];role:string;action?:string}
export const returnMeasureTitle='Удержалось ли снижение расходов'
const dayMs=86_400_000
const zero=BigInt(0)
const pos=(n:string)=>skuUnitPrice(n)
const cents=(n:string)=>skuMoneyCents(n)!
const date=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const adjacent=(a:Snapshot,b:Snapshot)=>a.basis===b.basis&&a.sample===b.sample&&Date.parse(b.start)-Date.parse(a.end)===dayMs

export function extractMeasurePair(reasons:ReturnReasons|undefined,key:string) {
  const rows=reasons?.rows.filter(row=>row.known&&reasonKey(row)===key)??[]
  if(rows.length!==1||!reasons||reasons.horizon!==7||reasons.windows.length!==2) return null
  const row=rows[0]
  if(row.measureSeries?.length!==2) return null
  const batch=reasons.windows.map((w,index)=>{
    const point=row.measureSeries![index], cost=skuMoneyCents(point.cost)
    if(point.period!==w.period||!w.basis||!date(w.start)||!date(w.end)||w.start>w.end||
       !point.version||!/^[a-f0-9]{64}$/.test(point.version)||cost===null||cost<zero||
       !Number.isSafeInteger(point.count)||point.count<0||(point.count===0&&cost!==zero)) return null
    const sample=w.period.includes('/')?7:22
    const debit=skuMoneyCents(point.debits),credit=skuMoneyCents(point.credits)
    const signed=debit!==null&&credit!==null&&debit>=zero&&credit>=zero&&debit-credit===cost
    return {...w,basis:w.basis,sample,version:point.version,cost:point.cost,count:point.count,refs:point.refs??[],
      ...(signed?{debits:point.debits,credits:point.credits,debitRefs:point.debitRefs,creditRefs:point.creditRefs}:{})} satisfies Snapshot
  })
  const [a,b]=batch
  return a&&b&&adjacent(a,b)?{label:`SKU ${row.sku} · ${row.reason}`,horizon:reasons.horizon,points:[a,b] as const}:null
}

export function lockReturnMeasure(reasons:ReturnReasons|undefined,action:ReturnAction,minimum:string) {
  const start=extractMeasurePair(reasons,action.key), threshold=pos(minimum)
  if(!start||threshold===null||threshold<=zero||!date(action.date)||!action.text.trim()||
      action.date<=start.points[0].end||action.date>start.points[1].start) return undefined
  return {action:{...action,text:action.text.trim().slice(0,160)},label:start.label,horizon:start.horizon,
    min:formatDriverMoney(threshold),base:start.points[0],after:[start.points[1]]} satisfies ReturnMeasure
}

export function advanceReturnMeasure(saved:ReturnMeasure,reasons?:ReturnReasons):ReturnMeasure {
  const incoming=extractMeasurePair(reasons,saved.action.key)
  if(!incoming) return {...saved,issue:'Новый комплект не подтверждает те же SKU, причину и семь дней наблюдения. Проверьте XLSX; решение приостановлено.'}
  const locked=[saved.base,...saved.after]
  const matches=incoming.points.filter(p=>locked.some(old=>old.period===p.period))
  const corrections=matches.flatMap(next=>{
    const old=locked.find(p=>p.period===next.period)!
    return old.version!==next.version||old.basis!==next.basis||old.sample!==next.sample||old.start!==next.start||old.end!==next.end
      || cents(old.cost)!==cents(next.cost)||old.count!==next.count?[{old,next}]:[]
  })
  if(corrections.length) return {...saved,corrections,issue:'Новая версия уже принятого окна. Базу и историю не заменяем автоматически; сначала сверьте исправление.'}
  if(saved.corrections?.some(change=>!matches.some(p=>p.period===change.old.period)))
    return {...saved,issue:'Верните сверенную версию спорного окна. Другой отчёт не отменяет замечание.'}
  const extra=incoming.points.filter(p=>!locked.some(old=>old.period===p.period))
  if(!matches.length||extra.length>1) return {...saved,issue:'Нет общего подтверждённого окна. Этот комплект нельзя добавить к зафиксированному циклу.'}
  if(saved.issue&&saved.after.length===2&&!matches.some(p=>p.period===saved.after[1].period))
    return {...saved,issue:'Повтор ранних XLSX не подтверждает последнее спорное окно. Перезагрузите его сверенную версию.'}
  if(!extra.length) return {...saved,issue:undefined,corrections:undefined}
  const last=locked[locked.length-1], next=extra[0]
  if(saved.after.length>=2||!adjacent(last,next)||next.start<saved.action.date||!matches.some(p=>p.period===last.period))
    return {...saved,issue:'Окно не продолжает зафиксированные два периода после меры. Зафиксированные версии сохранены.'}
  return {...saved,after:[...saved.after,next],issue:undefined,corrections:undefined}
}

export function withMeasureFee(measure:ReturnMeasure|undefined,input:string,source:string) {
  if(!measure) return undefined
  const amount=pos(input)
  return {...measure,fee:amount!==null&&source.trim()?{amount:formatDriverMoney(amount),source:source.trim().slice(0,160)}:undefined}
}

const short=(version:string)=>version.slice(0,12)
export function measureView(measure:ReturnMeasure) {
  const base=cents(measure.base.cost), threshold=cents(measure.min), rows:MeasureLine[]=[
    {label:`База · ${measure.base.period}`,amount:measure.base.cost,
      detail:`${measure.label}. Случаев: ${measure.base.count}. Версия ${short(measure.base.version)}.`,
      refs:measure.base.refs,role:'Зафиксированная база'},
  ]
  const impacts=measure.after.map(point=>base-cents(point.cost))
  measure.after.forEach((point,i)=>rows.push({label:`Окно ${i+1} · ${point.period}`,amount:point.cost,before:measure.base.cost,
    after:point.cost,delta:formatDriverMoney(-impacts[i],true),refs:point.refs,
    role:measure.issue?'Ранее подтверждённое окно — итог приостановлен':'Разница с базой',
    detail:`Случаев: ${point.count}. Версия ${short(point.version)}.`}))
  for(const {old,next} of measure.corrections??[]) rows.push({label:`Спорное исправление · ${old.period}`,amount:'',refs:next.refs,
    role:'Версия не принята',detail:`Принято: ${old.cost} (${short(old.version)}); новый XLSX: ${next.cost} (${short(next.version)}). Не новое окно.`})
  const valid=!measure.issue&&impacts.length===2
  const gross=impacts.reduce((sum,n)=>sum+n,zero)
  const fee=measure.fee?cents(measure.fee.amount):undefined
  const adjusted=fee===undefined?undefined:gross-fee
  const passed=impacts.filter(n=>n>=threshold).length
  const status=!valid?'Пока не решать':adjusted!==undefined&&fee!==undefined&&fee>zero&&adjusted<=zero?'Рассмотреть отмену':
    passed===2?'Оставить меру':passed===1?'Изменить меру':'Рассмотреть отмену'
  const worst=impacts.reduce((index,value,i)=>value<=impacts[index]?i:index,0)
  const evidence=measure.after[worst]
  const action=!valid?(measure.issue??'Добавьте второе закрытое окно с той же базой дат и семью днями наблюдения.'):
    status==='Оставить меру'?'Сохраните меру и проверьте следующий закрытый период.':
      `Сначала проверьте ${evidence?.period}: ${evidence?.refs[0]??'строки связанных возвратов'}. Решение продавец принимает сам.`
  rows.push({label:'Решение по мере',amount:valid?formatDriverMoney(gross,true):'',refs:evidence?.refs??[],role:status,action,
    detail:valid?(`Разница в пользу продавца против двух сопоставимых базовых окон: ${formatDriverMoney(gross,true)}. `+
      (adjusted===undefined?'Стоимость меры не подтверждена; итог с её учётом не посчитан.':
       `Стоимость за оба окна: ${measure.fee!.amount} (по данным продавца: ${measure.fee!.source}). Разница с её учётом: ${formatDriverMoney(adjusted,true)}.`))
      :'Совокупную разницу и рекомендацию не считаем, пока проверка не завершена.'})
  return {title:returnMeasureTitle,note:`Мера: ${measure.action.text} (${measure.action.date}). Порог на окно: ${measure.min}. `+
    (measure.base.sample===22?'Сравниваем возвраты первых 22 дней календарного месяца. ':'Сравниваем закрытые недели. ')+
    `Первые ${measure.horizon} дней после возврата. Разница не доказывает причинный эффект и не является прибылью.`,action,rows}
}
