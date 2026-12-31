import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'
import type {ReturnReasons} from './return-reason-impact'
import type {MeasureLine,MeasureSnapshot} from './return-measure'
import {reviewWindows,type DecisionCost,type WindowReview} from './return-decision'
import type {ReturnWatch} from './return-watch'

export type ReturnReview=WindowReview&{previous:ReturnWatch&{next:readonly [MeasureSnapshot,MeasureSnapshot]};
  firstStart:string;tolerance:string;cost?:DecisionCost}
export const returnReviewTitle='Где изменилась экономия по возвратам'
const zero=BigInt(0)
const cents=(s:string)=>skuMoneyCents(s)!
const signed=(n:bigint)=>formatDriverMoney(n,true)
const money=(n:bigint)=>formatDriverMoney(n)
const total=(rows:readonly MeasureSnapshot[])=>rows.reduce((n,r)=>n+cents(r.cost),zero)
const ver=(row:MeasureSnapshot)=>row.version.slice(0,12)

export function lockReturnReview(watch:ReturnWatch|undefined,tolerance:string):ReturnReview|undefined{
  if(!watch?.next||watch.issue||skuUnitPrice(tolerance)===null) return undefined
  const firstStart=new Date(Date.parse(watch.next[1].end)+86_400_000).toISOString().slice(0,10)
  return {previous:structuredClone({...watch,next:watch.next}),firstStart,tolerance}
}

export function advanceReturnReview(run:ReturnReview,reasons?:ReturnReasons):ReturnReview{
  const w=run.previous,p=w.previous
  return reviewWindows(run,reasons,{key:p.prior.action.key,anchor:p.prior.base,firstStart:run.firstStart,
    locked:[p.prior.base,...p.prior.after,...p.next,...w.next]})
}

export function withReviewCost(run:ReturnReview|undefined,draft:DecisionCost):ReturnReview|undefined{
  if(!run) return undefined
  const parsed=skuUnitPrice(draft.amount)
  return {...run,cost:parsed!==null&&draft.source.trim()&&
      (run.previous.previous.input.kind!=='cancel'||parsed!==zero||draft.stopped)
    ?{amount:money(parsed),source:draft.source.trim().slice(0,160),stopped:draft.stopped}:undefined}
}

type Driver={kind:'debit'|'credit';delta:bigint;refs:string[]}
export function splitReturnCosts(before:MeasureSnapshot,after:MeasureSnapshot){
  const read=(r:MeasureSnapshot)=>{
    const d=skuMoneyCents(r.debits),c=skuMoneyCents(r.credits)
    const debit=r.debitRefs??[],credit=r.creditRefs??[]
    if(d===null||c===null||d<zero||c<zero||d-c!==cents(r.cost)||
      (d>zero&&!debit.some(s=>s.trim()))||(c>zero&&!credit.some(s=>s.trim()))) return undefined
    return {d,c,debit,credit}
  }
  const a=read(before),b=read(after)
  if(!a||!b) return undefined
  const debit:Driver={kind:'debit',delta:b.d-a.d,refs:Array.from(new Set([...b.debit,...a.debit]))}
  // When the credit disappeared, point first to the prior XLSX where it existed.
  const credit:Driver={kind:'credit',delta:a.c-b.c,refs:Array.from(new Set([...(a.c>b.c?a.credit:b.credit),...(a.c>b.c?b.credit:a.credit)]))}
  const net=cents(after.cost)-cents(before.cost)
  return debit.delta+credit.delta===net?{before,after,drivers:[debit,credit],net}:undefined
}

type Pair=NonNullable<ReturnType<typeof splitReturnCosts>>
const priority=(rows:Pair[])=>rows.flatMap((pair,index)=>pair.drivers.map(d=>({...d,index})))
  .filter(d=>d.delta>zero).sort((a,b)=>a.delta===b.delta?a.index-b.index:a.delta>b.delta?-1:1)[0]
const title=(kind:Driver['kind'])=>kind==='debit'?'начисления':'сторно и отрицательные корректировки'
const reference=(items:readonly MeasureSnapshot[])=>items.map(r=>`${r.period}, версия ${ver(r)}`).join('; ')
const describe=(pair:Pair,caption:string,phase:string):MeasureLine[]=>{
  const {before,after,net,drivers}=pair
  return [{label:caption,amount:signed(net),before:before.cost,after:after.cost,delta:signed(net),refs:after.refs,
    role:phase,detail:`${reference([before,after])}. Два вклада ниже — части этой разницы, не отдельные расходы.`},
  ...drivers.map(d=>({label:`${caption} · ${title(d.kind)}`,amount:signed(d.delta),delta:signed(d.delta),refs:d.refs,role:'Часть разницы окна',
    detail:d.kind==='debit'?`Начислено: ${before.debits} → ${after.debits}.`:
      `Уменьшение расхода: ${before.credits} → ${after.credits}. Меньше сторно — выше итоговый расход.`})) ]
}

export function reviewView(review:ReturnReview){
  const w=review.previous,p=w.previous,kind=p.input.kind,base=p.prior.base
  const rawBase=kind==='keep'?cents(base.cost)*BigInt(2):total(p.prior.after)
  const baseFee=kind==='keep'?zero:p.prior.fee?cents(p.prior.fee.amount):undefined
  const beforeWatchFee=p.cost?cents(p.cost.amount):undefined
  const lastFee=w.cost?cents(w.cost.amount):undefined
  const newFee=review.cost?cents(review.cost.amount):undefined
  const original=baseFee===undefined?undefined:rawBase+baseFee
  const previous=beforeWatchFee===undefined?undefined:total(p.next)+beforeWatchFee
  const last=lastFee===undefined?undefined:total(w.next)+lastFee
  const oldPairs=p.next.map((row,i)=>splitReturnCosts(row,w.next[i]))
  const keptPairs=kind==='keep'?p.prior.after.map((row,i)=>splitReturnCosts(row,w.next[i])):[]
  const nextPairs=review.next?.map((row,i)=>splitReturnCosts(w.next[i],row))
  const history=oldPairs.every((r):r is Pair=>!!r)?oldPairs:undefined
  const kept=keptPairs.length===2&&keptPairs.every((r):r is Pair=>!!r)?keptPairs:undefined
  const current=!review.issue&&nextPairs?.every((r):r is Pair=>!!r)?nextPairs:undefined
  const active=current&&history
  const histCost=beforeWatchFee!==undefined&&lastFee!==undefined?lastFee-beforeWatchFee:undefined
  const newCost=newFee!==undefined&&lastFee!==undefined?newFee-lastFee:undefined
  const lastMove=history&&previous!==undefined&&last!==undefined&&histCost!==undefined&&
    history.reduce((s,d)=>s+d.net,zero)+histCost===last-previous?last-previous:undefined
  const newRaw=active?total(review.next!):undefined
  const newFull=newRaw!==undefined&&newFee!==undefined?newRaw+newFee:undefined
  const verified=active&&last!==undefined&&newFull!==undefined&&newCost!==undefined&&
    current.reduce((s,d)=>s+d.net,zero)+newCost===newFull-last
  const retained=verified&&original!==undefined?original-newFull!:undefined
  const incremental=verified&&previous!==undefined?previous-newFull!:undefined
  const movement=verified?last!-newFull!:undefined
  const tolerance=skuUnitPrice(review.tolerance)!
  const topCurrent=priority(current??[])
  const useKept=!!kept&&total(p.prior.after)===total(p.next)
  const topHistory=priority(useKept?kept!:history??[])
  const top=topCurrent??topHistory
  const feeFirst=kind==='cancel'&&(newFee===undefined||newFee>zero)
  const status=!verified?'Пока не решать':kind==='change'?
    (incremental===undefined?'Пока не решать':incremental<=zero?'Ухудшилось':topCurrent&&movement!>=zero?
      'Общий итог удержался, но одно окно ухудшилось':movement!< -tolerance?'Ослабло':'Удержалось'):
    (retained===undefined?'Пока не решать':retained<=zero?'Ухудшилось':movement!< -tolerance?'Ослабло':
      topCurrent&&movement!>=zero?'Общий итог удержался, но одно окно ухудшилось':
      movement!<zero?'В пределах допуска':'Удержалось')
  const action=!review.next||review.issue?(review.issue??`Загрузите два полных окна начиная с ${review.firstStart}.`):
    !active?'Сначала сверьте контрольные суммы и знаки начислений и сторно. Источник разницы не подтверждён.':
    feeFirst?'Сначала подтвердите, что списания за отменённую меру не вернулись. '+(top?
      `Затем проверьте ${title(top.kind)} окна ${top.index+1}: ${top.refs[0]}.`:''):
    !verified?'Подтвердите стоимость меры во всех сравниваемых окнах.':
    top?`Сначала проверьте ${title(top.kind)} окна ${top.index+1}: ${top.refs[0]}. Неблагоприятный вклад: ${signed(top.delta)}`+
      (!topCurrent&&useKept?' к неделям решения оставить.':'.'):
      'В новых окнах подтверждённого неблагоприятного вклада нет; сверьте следующий закрытый период.'
  const rows:MeasureLine[]=[
    {label:'Исходная база',amount:original===undefined?'':money(original),detail:kind==='keep'?
      `Два окна по базовому XLSX: версия ${ver(base)}.`:`Зафиксированные окна: ${reference(p.prior.after)}.`,
      refs:kind==='keep'?base.refs:p.prior.after.flatMap(r=>r.refs),role:'Зафиксированная опора'},
    {label:'Последняя подтверждённая экономия против исходной базы',
      amount:last!==undefined&&original!==undefined?signed(original-last):'',refs:w.next.flatMap(r=>r.refs),
      role:'Не изменяется при загрузке',detail:`Окна: ${reference(w.next)}.`},
  ]
  if(kind==='change') rows.push({label:'Дополнительная экономия на последней проверке',
    amount:last!==undefined&&previous!==undefined?signed(previous-last):'',refs:w.next.flatMap(r=>r.refs),
    detail:`Опора до точечной доработки: ${previous===undefined?'не подтверждена':money(previous)}.`,role:'Зафиксированный итог до нового цикла'})
  history?.forEach((row,i)=>rows.push(...describe(row,`Прошлая разница · окно ${i+1}`,'Ранее сверенная разница')))
  kept?.forEach((row,i)=>rows.push(...describe(row,`К неделям решения оставить · окно ${i+1}`,
    'Отдельная опора — не прибавлять к прошлой разнице')))
  if(lastMove!==undefined) rows.push({label:'Почему изменился прошлый результат',amount:signed(lastMove),refs:topHistory?.refs??[],
    detail:`Логистика: ${signed(history!.reduce((s,d)=>s+d.net,zero))}; стоимость меры: ${signed(histCost!)}. Плюс — рост расходов.`,role:'Историческая разница, не новый расход'})
  current?.forEach((row,i)=>rows.push(...describe(row,`Новая разница · окно ${i+1}`,'Разница относительно последней проверки')))
  if(active) rows.push({label:'Стоимость меры в новом цикле',amount:newFee===undefined?'':money(newFee),
    before:w.cost?.amount,after:review.cost?.amount,delta:newCost===undefined?undefined:signed(newCost),refs:[],
    detail:`Прежде: ${w.cost?.source??'источник не указан'}. Сейчас: ${review.cost?.source??'источник не указан'}.`,
    role:newCost===undefined?'Стоимость подтверждена не полностью':'По источникам продавца'})
  for(const item of review.changes??[]) rows.push({label:`Спорное исправление · ${item.old.period}`,amount:'',
    detail:`Принято: ${item.old.cost} (${ver(item.old)}); в новом XLSX: ${item.next.cost} (${ver(item.next)}).`,refs:item.next.refs,role:'Версия не принята'})
  rows.push({label:'Экономия против исходной базы',amount:retained===undefined?'':signed(retained),
    before:retained===undefined?undefined:money(original!),after:retained===undefined?undefined:money(newFull!),
    refs:top?.refs??[],role:status,action,detail:retained===undefined?'Итог не подтверждён.':'Плюс означает экономию.'})
  if(kind==='change') rows.push({label:'Удержалось дополнительно против результата до доработки',amount:incremental===undefined?'':signed(incremental),
    before:incremental===undefined?undefined:money(previous!),after:incremental===undefined?undefined:money(newFull!),
    refs:top?.refs??[],role:status,detail:'Это часть общей экономии, не прибавляйте её второй раз.'})
  rows.push({label:'Изменение экономии против последней проверки',amount:movement===undefined?'':signed(movement),
    before:movement===undefined?undefined:money(last!),after:movement===undefined?undefined:money(newFull!),
    refs:top?.refs??[],role:status,detail:'Плюс — экономия выросла; минус — часть экономии потеряна.'})
  return {title:returnReviewTitle,rows,action,note:`С ${review.firstStart}. Первые 7 дней после возврата; ${base.sample===22?'возвраты первых 22 дней месяца':'сопоставимые недели'}. `+
    `Допуск к прошлому результату: ${money(tolerance)}. Начисления и сторно не доказывают причину возврата или эффект меры.`}
}
