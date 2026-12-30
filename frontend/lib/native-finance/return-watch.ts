import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'
import type {ReturnReasons} from './return-reason-impact'
import type {MeasureLine,MeasureSnapshot} from './return-measure'
import {firstFullWindow,reviewWindows,type DecisionCost,type ReturnDecision,type WindowReview} from './return-decision'

export type WatchInput={date:string;text:string;tolerance:string;minimum:string}
export type ReturnWatch=WindowReview&{previous:ReturnDecision&{next:readonly [MeasureSnapshot,MeasureSnapshot]};
  firstStart:string;input:WatchInput;cost?:DecisionCost}
export const returnWatchTitle='Удержалось ли снижение после проверки'
const zero=BigInt(0)
const cents=(s:string)=>skuMoneyCents(s)!
const rub=(n:bigint)=>formatDriverMoney(n,true)
const amount=(n:bigint)=>formatDriverMoney(n)
const sum=(list:readonly MeasureSnapshot[])=>list.reduce((total,row)=>total+cents(row.cost),zero)
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const version=(r:MeasureSnapshot)=>r.version.slice(0,12)

export function lockReturnWatch(previous:ReturnDecision|undefined,input:WatchInput):ReturnWatch|undefined{
  if(!previous?.next||previous.issue||skuUnitPrice(input.tolerance)===null||skuUnitPrice(input.minimum)===null) return undefined
  const end=previous.next[1].end
  const nextDay=new Date(Date.parse(end)+86_400_000).toISOString().slice(0,10)
  const change=previous.input.kind==='change'
  if(change&&(!validDate(input.date)||input.date<nextDay||!input.text.trim())) return undefined
  return {previous:structuredClone({...previous,next:previous.next}),input:{
    ...input,date:change?input.date:nextDay,text:change?input.text.trim().slice(0,160):''
  },firstStart:firstFullWindow(change?input.date:nextDay,previous.prior.base.sample===7)}
}

export function advanceReturnWatch(run:ReturnWatch,reasons?:ReturnReasons):ReturnWatch{
  const p=run.previous
  return reviewWindows(run,reasons,{key:p.prior.action.key,anchor:p.prior.base,
    firstStart:run.firstStart,locked:[p.prior.base,...p.prior.after,...p.next]})
}

export function withWatchCost(run:ReturnWatch|undefined,draft:DecisionCost):ReturnWatch|undefined{
  if(!run) return undefined
  const parsed=skuUnitPrice(draft.amount)
  const zeroIsProved=run.previous.input.kind!=='cancel'||draft.stopped||parsed!==zero
  const cost=parsed!==null&&draft.source.trim()&&zeroIsProved?
    {amount:amount(parsed),source:draft.source.trim().slice(0,160),stopped:draft.stopped}:undefined
  return {...run,cost}
}

function firstWindowDrivers(old:MeasureSnapshot,prior:MeasureSnapshot):MeasureLine|undefined{
  const before=old.debits&&old.credits?[cents(old.debits),cents(old.credits)]:undefined
  const after=prior.debits&&prior.credits?[cents(prior.debits),cents(prior.credits)]:undefined
  if(!before||!after) return undefined
  const debit=after[0]-before[0], reversal=before[1]-after[1]
  return {label:'Что изменило первое окно Ozon',amount:rub(debit+reversal),before:old.cost,after:prior.cost,
    delta:rub(debit+reversal),refs:Array.from(new Set([...old.refs,...prior.refs])),
    detail:`Начисления: ${old.debits} → ${prior.debits} (вклад ${rub(debit)}). Сторно: ${old.credits} → ${prior.credits} (вклад ${rub(reversal)}).`,
    role:'Подтверждённые денежные строки, не причина возврата'}
}

export function watchView(run:ReturnWatch){
  const p=run.previous, kind=p.input.kind, base=p.prior.base
  const rawBase=kind==='keep'?cents(base.cost)*BigInt(2):sum(p.prior.after)
  const originalFee=kind==='keep'?zero:p.prior.fee?cents(p.prior.fee.amount):undefined
  const rawPrevious=sum(p.next), oldFee=p.cost?cents(p.cost.amount):undefined
  const newFee=run.cost?cents(run.cost.amount):undefined
  const fullBase=originalFee===undefined?undefined:rawBase+originalFee
  const fullPrevious=oldFee===undefined?undefined:rawPrevious+oldFee
  const oldBenefit=fullBase!==undefined&&fullPrevious!==undefined?fullBase-fullPrevious:undefined
  const rows:MeasureLine[]=[
    {label:'Исходная база',amount:fullBase===undefined?'':amount(fullBase),refs:kind==='keep'?base.refs:p.prior.after.flatMap(r=>r.refs),
      role:'Не изменяется при новой загрузке',detail:`Логистика: ${amount(rawBase)}. `+
        (kind==='keep'?`Два сопоставимых окна по базовому XLSX: версия ${version(base)}.`:
          `Прежние окна: ${p.prior.after.map(r=>`${r.period}, версия ${version(r)}`).join('; ')}.`)},
    {label:'Последний подтверждённый результат',amount:oldBenefit===undefined?'':rub(oldBenefit),
      refs:p.next.flatMap(r=>r.refs),role:'Экономия против исходной базы',
      detail:`Логистика: ${amount(rawPrevious)}. Окна: ${p.next.map(r=>`${r.period}, версия ${version(r)}`).join('; ')}. `+
        (oldFee===undefined?'Стоимость недоступна.':`Стоимость меры: ${amount(oldFee)}.`)},
  ]
  if(kind==='change'){
    const drivers=firstWindowDrivers(p.prior.after[0],p.next[0])
    if(drivers) rows.push(drivers)
  }
  const diffs=run.next?.map((row,i)=>cents(row.cost)-cents(p.next[i].cost))??[]
  run.next?.forEach((row,i)=>rows.push({label:`Новое окно ${i+1} · ${row.period}`,amount:row.cost,
    before:p.next[i].cost,after:row.cost,delta:rub(diffs[i]),refs:row.refs,
    detail:`Случаев: ${row.count}. Версия ${version(row)}.`,
    role:run.issue?'Ранее подтверждённое окно — итог приостановлен':'Разница логистики с прошлой проверкой'}))
  for(const item of run.changes??[]) rows.push({label:`Спорное исправление · ${item.old.period}`,amount:'',
    detail:`Принято: ${item.old.cost} (${version(item.old)}); в новом XLSX: ${item.next.cost} (${version(item.next)}).`,
    refs:item.next.refs,role:'Версия не принята'})
  const known=run.next&&!run.issue
  const logistics=known?sum(run.next!):undefined
  const total=logistics!==undefined&&newFee!==undefined?logistics+newFee:undefined
  const benefit=total!==undefined&&fullBase!==undefined?fullBase-total:undefined
  const since=total!==undefined&&fullPrevious!==undefined?fullPrevious-total:undefined
  const tolerance=skuUnitPrice(run.input.tolerance)!, minimum=skuUnitPrice(run.input.minimum)!
  const worst=diffs[1]>diffs[0]?1:0
  const refs=run.next?.[kind==='change'&&diffs[1]<=tolerance?0:worst]?.refs??[]
  let state='Пока не решать'
  if(benefit!==undefined&&since!==undefined){
    if(kind==='change'){
      state=since<zero?'Ухудшилось':since===zero||since<minimum||diffs[0]>=zero||diffs[1]>tolerance?
        'Ослабло':'Доработка подтвердилась'
    }else{
      state=benefit<=zero?'Ухудшилось':(-since>tolerance||diffs.some(d=>d>tolerance)||benefit<minimum)?'Ослабло':
        since<zero?'Удержалось в пределах допуска':'Удержалось'
    }
  }
  if(known){
    rows.push({label:'Новая обратная логистика',amount:amount(logistics!),before:amount(rawPrevious),after:amount(logistics!),
      delta:rub(logistics!-rawPrevious),refs,role:'Изменение логистики',detail:'Отрицательная разница означает снижение расходов.'})
    rows.push({label:'Стоимость меры в новом цикле',amount:newFee===undefined?'':amount(newFee),
      before:p.cost?.amount,after:run.cost?.amount,delta:oldFee!==undefined&&newFee!==undefined?rub(newFee-oldFee):undefined,
      refs:[],role:oldFee===undefined||newFee===undefined?'Стоимость подтверждена не полностью':'По источникам продавца',
      detail:`Прежде: ${p.cost?.source??'источник не указан'}. Сейчас: ${run.cost?.source??'источник не указан'}.`})
  }
  const action=!known?(run.issue??`Загрузите два полных окна, начиная с ${run.firstStart}.`):
    state==='Пока не решать'?'Подтвердите стоимость меры и возможные списания до и после проверки.':
    kind==='cancel'&&newFee!==undefined&&newFee>zero?'Проверьте источник стоимости: списание вернулось или это разовая плата за отмену?':
    kind==='change'&&state==='Доработка подтвердилась'?
      `Сверьте снижение в первом окне (${refs[0]??'строки XLSX'}) и снова проконтролируйте второе окно.`:
    state.startsWith('Удержалось')?'Сохраните решение; перепроверьте следующий закрытый период.':
    `Сначала проверьте ${run.next![worst].period}: ${run.next![worst].refs[0]??'строки связанных возвратов'}. Не меняйте меру по одному начислению.`
  rows.push({label:'Сколько удержалось против исходной базы',amount:benefit===undefined?'':rub(benefit),
    before:benefit===undefined?undefined:amount(fullBase!),after:benefit===undefined?undefined:amount(total!),
    delta:benefit===undefined?undefined:rub(benefit),refs,role:state,action,
    detail:benefit===undefined?'Общий итог недоступен.':'Плюс означает экономию. Разница не доказывает причинный эффект.'})
  rows.push({label:'Изменение против прошлой проверки',amount:since===undefined?'':rub(since),
    before:since===undefined?undefined:amount(fullPrevious!),after:since===undefined?undefined:amount(total!),
    delta:since===undefined?undefined:rub(since),refs,role:'Сравнение с последним подтверждением',
    detail:since===undefined?'Общий итог недоступен.':'Эту разницу не прибавляют повторно к экономии против исходной базы.'})
  return {title:returnWatchTitle,action,note:`Зафиксированные окна с ${run.firstStart}. `+
    `Первые 7 дней расходов после возврата; ${base.sample===22?'возвраты первых 22 дней месяца':'сопоставимые недели'}. `+
    `Допуск: ${amount(tolerance)}. Минимум: ${amount(minimum)}.`+(kind==='change'?` Точечная доработка: ${run.input.text} (${run.input.date}).`:''),rows}
}
