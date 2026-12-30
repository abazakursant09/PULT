import {logisticsGrowthView} from './logistics-growth'
import {formatDriverMoney,roundDriverDivision,skuMoneyCents} from './money'
import type {NativeFinancePreview} from './types'

type Metric = {label:string; total:boolean; before:bigint; after:bigint; countBefore?:number; countAfter?:number; unit?:string; refs:string[]}
type Capture = {pair:[string,string]; metrics:Metric[]; focus?:string; basis?:string}
export type UploadComparison = {label:string; period:string; status:string; explanation:string; refs:string[];
  before?:string; after?:string; delta?:string; perOperation?:string}
const DAY=86_400_000
const zero=BigInt(0)
const iso=/^\d{4}-\d{2}-\d{2}$/
const ru=(s:string)=>s.split('-').reverse().join('.')
const date=(s:string)=>iso.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const refs=(r:string[])=>Array.from(new Set(r.filter(s=>s.trim()))).sort()

export function captureLogistics(preview:NativeFinancePreview):Capture|null {
  const view=logisticsGrowthView(preview.logisticsGrowth)
  if(!view||view.conflict||!preview.intake||preview.documentReview?.documents.some(d=>d.status==='hold')) return null
  const windows=view.period?.split('→').map(s=>s.trim())
  if(windows?.length!==2) return null
  const pair=windows.map(window=>{
    const matches=preview.intake!.periods.filter(range=>{
      const [start,end,...rest]=range.split('/')
      if(rest.length||!start||!end||!date(start)||!date(end)||start>end) return false
      return window===`${ru(start)}–${ru(end)}`||
        (window===start.slice(0,7)&&start.endsWith('-01')&&new Date(Date.parse(end)+DAY).toISOString().slice(0,10)===nextMonth(start))
    })
    return matches.length===1?matches[0]:null
  })
  const [before,after]=pair
  if(!before||!after||before.split('/')[1]>=after.split('/')[0]) return null
  const metrics=(view.total?[view.total,...view.rows]:view.rows).flatMap(r=>{
    const evidence=refs(r.refs)
    return evidence.length&&r.beforeCents>=BigInt(0)&&r.afterCents>=BigInt(0)?[{
      label:r.label,total:r===view.total,before:r.beforeCents,after:r.afterCents,refs:evidence,unit:r.unit,
      countBefore:r.countBefore,countAfter:r.countAfter,
    }]:[]
  })
  const first=(skuMoneyCents(view.residual)??zero)>(view.first?.change??zero)?null:view.first??view.total
  return metrics.length?{pair:[before,after],metrics,focus:first?.label,basis:view.comparisonBasis}:null
}

function nextMonth(start:string) {
  const d=new Date(start); d.setUTCMonth(d.getUTCMonth()+1); return d.toISOString().slice(0,10)
}

function comparableWindows(left:string,right:string) {
  const [ls,le]=left.split('/'),[rs,re]=right.split('/')
  const adjacent=Date.parse(rs)-Date.parse(le)===DAY
  const full=(s:string,e:string)=>s.endsWith('-01')&&new Date(Date.parse(e)+DAY).toISOString().slice(0,10)===nextMonth(s)
  return adjacent&&(Date.parse(le)-Date.parse(ls)===Date.parse(re)-Date.parse(rs)||full(ls,le)&&full(rs,re))
}

const noComparison=(explanation:string):UploadComparison=>({label:'Расходы на логистику',period:'',status:'Данные несопоставимы',explanation,refs:[]})
const validCount=(n:number|undefined):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0

export function compareLogistics(previous:Capture,current:Capture|null):UploadComparison {
  if(!current) return noComparison('Новый комплект не подтверждает логистику за два периода. Сумму изменения не считаем.')
  const correction=previous.pair.every((p,i)=>p===current.pair[i])
  const rolling=previous.pair[1]===current.pair[0]&&comparableWindows(previous.pair[1],current.pair[1])
  if(!correction&&!rolling) return noComparison('Периоды не совпадают и не образуют последовательную сверку с общей точкой. Сумму не сравниваем.')
  if(previous.basis!==current.basis) return noComparison('В отчётах различается база дат услуг. Сумму изменения не считаем.')
  const matched=previous.metrics.flatMap(prior=>{
    const currentMatches=current.metrics.filter(row=>row.label===prior.label&&row.total===prior.total)
    return currentMatches.length===1?[{prior,next:currentMatches[0]}]:[]
  })
  if(!matched.length) return noComparison('В новом комплекте нет той же подтверждённой статьи логистики.')
  if(rolling&&(matched.length!==previous.metrics.length||matched.length!==current.metrics.length))
    return noComparison('Состав подтверждённых статей изменился. Добавьте сопоставимые отчёты; сумму эффекта не считаем.')
  const consistent=matched.filter(({prior,next})=>!rolling||prior.after===next.before&&
    (!prior.unit||!next.unit||prior.unit===next.unit)&&
    (!validCount(prior.countAfter)||!validCount(next.countBefore)||prior.countAfter===next.countBefore))
  if(matched.some(m=>m.prior.total)&&!consistent.some(m=>m.prior.total))
    return noComparison('Новый файл иначе показывает общий итог за общий период. Проверьте прежний и новый отчёты отдельно.')
  if(!consistent.length) return noComparison('Новый файл иначе показывает общий период. Сначала сверьте исходные строки; эффект не считаем.')
  // Follow the previous action, not the current winner or the overall total.
  const focus=consistent.find(m=>m.prior.label===previous.focus)
  if(!focus) return noComparison('Статья, которую нужно было проверить, не подтверждается в обоих отчётах. Сумму эффекта не считаем.')
  const {prior,next}=focus
  const delta=next.after-prior.after
  const sameAmounts=previous.metrics.length===current.metrics.length&&matched.length===previous.metrics.length&&
    matched.every(({prior,next})=>prior.before===next.before&&prior.after===next.after&&prior.unit===next.unit&&
      prior.countBefore===next.countBefore&&prior.countAfter===next.countAfter)
  const denominator=prior.unit&&prior.unit===next.unit&&validCount(prior.countAfter)&&validCount(next.countAfter)
    ? `${formatDriverMoney(roundDriverDivision(prior.after,BigInt(prior.countAfter)))} → ${formatDriverMoney(roundDriverDivision(next.after,BigInt(next.countAfter)))} за операцию одного типа.` : undefined
  return {label:next.label,period:rolling?`${previous.pair[1]} → ${current.pair[1]}`:current.pair[1],
    status:correction&&sameAmounts?'Подтверждённые показатели не изменились':delta===zero?'Расход по статье не изменился':delta>zero?'Расход вырос':'Расход уменьшился',
    explanation:correction?'Сверка версий отчёта за тот же период. Это уточнение данных, не результат действия продавца.':
      'Сравнение подтверждённых расходов. Изменение не доказывает, что его вызвало действие продавца.',
    before:formatDriverMoney(prior.after),after:formatDriverMoney(next.after),delta:formatDriverMoney(delta,true),
    refs:refs([...prior.refs,...next.refs]),perOperation:denominator}
}
