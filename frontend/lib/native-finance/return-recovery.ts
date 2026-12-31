import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'
import type {ReturnReasons} from './return-reason-impact'
import type {MeasureLine,MeasureSnapshot} from './return-measure'
import {reviewWindows,type DecisionCost,type WindowReview} from './return-decision'
import {splitReturnCosts,type ReturnReview} from './return-review'

export type ReturnRecovery=WindowReview&{previous:ReturnReview&{next:readonly [MeasureSnapshot,MeasureSnapshot]};
  firstStart:string;cost?:DecisionCost}
export const returnRecoveryTitle='Вернулась ли потерянная экономия'
const z=BigInt(0)
const cents=(s:string)=>skuMoneyCents(s)!
const signed=(n:bigint)=>formatDriverMoney(n,true)
const money=(n:bigint)=>formatDriverMoney(n)
const total=(rows:readonly MeasureSnapshot[])=>rows.reduce((n,r)=>n+cents(r.cost),z)
const ver=(row:MeasureSnapshot)=>row.version.slice(0,12)
const fee=(record:{cost?:DecisionCost})=>record.cost?cents(record.cost.amount):undefined
const label=(kind:'debit'|'credit')=>kind==='debit'?'начисления':'сторно и отрицательные корректировки'

export function lockReturnRecovery(previous:ReturnReview|undefined):ReturnRecovery|undefined{
  if(!previous?.next||previous.issue||previous.next.some((p,i)=>!splitReturnCosts(previous.previous.next[i],p))) return undefined
  const firstStart=new Date(Date.parse(previous.next[1].end)+86_400_000).toISOString().slice(0,10)
  return {previous:structuredClone({...previous,next:previous.next}),firstStart}
}

export function advanceReturnRecovery(run:ReturnRecovery,reasons?:ReturnReasons):ReturnRecovery{
  const r=run.previous,w=r.previous,p=w.previous
  return reviewWindows(run,reasons,{key:p.prior.action.key,anchor:p.prior.base,firstStart:run.firstStart,
    locked:[p.prior.base,...p.prior.after,...p.next,...w.next,...r.next]})
}

export function withRecoveryCost(run:ReturnRecovery|undefined,draft:DecisionCost):ReturnRecovery|undefined{
  if(!run) return undefined
  const parsed=skuUnitPrice(draft.amount)
  const cancel=run.previous.previous.previous.input.kind==='cancel'
  return {...run,cost:parsed!==null&&draft.source.trim()&&(!cancel||parsed!==z||draft.stopped)?
    {amount:money(parsed),source:draft.source.trim().slice(0,160),stopped:draft.stopped}:undefined}
}

type Pair=NonNullable<ReturnType<typeof splitReturnCosts>>
function drivers(pair:Pair,index:number):MeasureLine[]{
  const {before,after}=pair
  return pair.drivers.map(d=>({label:`Окно ${index+1} · ${label(d.kind)}`,amount:signed(d.delta),delta:signed(d.delta),
    refs:d.refs,role:'Часть разницы расходов, не отдельная сумма',
    detail:d.kind==='debit'?`Начислено: ${before.debits} → ${after.debits}.`:
      `Уменьшение расхода: ${before.credits} → ${after.credits}.`}))
}

export function recoveryView(run:ReturnRecovery){
  const r=run.previous,w=r.previous,p=w.previous,kind=p.input.kind,base=p.prior.base
  const preLossFee=fee(p),reviewFee=fee(r),newFee=fee(run)
  const baseFee=kind==='keep'?z:p.prior.fee?cents(p.prior.fee.amount):undefined
  const origin=baseFee===undefined?undefined:baseFee+(kind==='keep'?cents(base.cost)*BigInt(2):total(p.prior.after))
  const preLoss=preLossFee===undefined?undefined:total(p.next)+preLossFee
  const reviewed=reviewFee===undefined?undefined:total(r.next)+reviewFee
  const target=kind==='change'?0:kind==='cancel'?1:
    (cents(w.next[0].cost)-cents(p.prior.after[0].cost)>=cents(w.next[1].cost)-cents(p.prior.after[1].cost)?0:1)
  const reference=kind==='change'?w.next:kind==='keep'?p.prior.after:p.next
  const loss=splitReturnCosts(reference[target],r.next[target])
  const trigger=loss?.drivers.filter(d=>d.delta>z).sort((a,b)=>a.delta===b.delta?0:a.delta>b.delta?-1:1)[0]
  const pairs=!run.issue?run.next?.map((row,i)=>splitReturnCosts(r.next[i],row)):undefined
  const current=pairs?.length===2&&pairs.every((d):d is Pair=>!!d)?pairs:undefined
  const now=current&&newFee!==undefined?total(run.next!)+newFee:undefined
  const change=reviewed!==undefined&&now!==undefined?reviewed-now:undefined
  const baseSaving=origin!==undefined&&now!==undefined?origin-now:undefined
  const previousSaving=preLoss!==undefined&&now!==undefined?preLoss-now:undefined
  const deficit=kind!=='change'&&reviewed!==undefined&&preLoss!==undefined?reviewed-preLoss:undefined
  const floor=reviewed!==undefined&&preLoss!==undefined?preLoss-reviewed:undefined
  const improvement=current?-current[target].net:undefined
  const main=current&&trigger?current[target].drivers.find(d=>d.kind===trigger.kind):undefined
  const componentImproved=!!main&&main.delta<z
  const secondProtected=!!current&&current[1].net<=z
  const complete=change!==undefined&&baseSaving!==undefined&&previousSaving!==undefined&&!!trigger
  let state='Пока не решать'
  if(complete){
    if(kind==='change'){
      const firstRestored=cents(current![0].after.cost)<=cents(reference[0].cost)
      const kept=previousSaving!>=floor!&&floor!>z
      state=!kept?'Дополнительная экономия не удержалась':!firstRestored||!componentImproved||-main!.delta<loss!.net?'Экономия удержалась, источник роста не устранён':
        !secondProtected?'Экономия удержалась, но второе окно ухудшилось':'Рост первого окна убран, экономия удержалась'
    }else{
      state=kind==='cancel'&&newFee!>z?'Списания за отменённую меру вернулись':
        deficit===undefined||deficit<=z?'Нет подтверждённой потери для возврата':
        change!<=z?'Экономия не вернулась':
        change!<deficit?'Экономия вернулась частично':
        improvement!<deficit||!componentImproved||-main!.delta<deficit?'Деньги вернулись, но не из целевого вклада':'Экономия вернулась'
    }
  }
  const rows:MeasureLine[]=[
    {label:'Исходная база',amount:origin===undefined?'':money(origin),refs:kind==='keep'?base.refs:p.prior.after.flatMap(o=>o.refs),
      detail:'Опора не переписывается новой загрузкой.',role:'Зафиксированная опора'},
    {label:kind==='change'?'Итог до доработки':'Результат до потери',amount:preLoss===undefined?'':money(preLoss),
      refs:p.next.flatMap(o=>o.refs),detail:p.next.map(o=>`${o.period} · ${ver(o)}`).join('; '),role:'Зафиксированная опора'},
    {label:'Последняя проверка',amount:reviewed===undefined?'':money(reviewed),refs:r.next.flatMap(o=>o.refs),
      detail:r.next.map(o=>`${o.period} · ${ver(o)}`).join('; '),role:'Зафиксированная опора'},
  ]
  if(loss&&trigger) rows.push({label:`Что выросло раньше · окно ${target+1}`,amount:signed(trigger.delta),refs:trigger.refs,
    detail:`Крупнейший вклад: ${label(trigger.kind)}. Общая разница окна: ${signed(loss.net)}. `+
      (kind==='keep'?'Сравнение с неделями решения оставить; не прибавлять к соседним циклам.':'Сравнение с принятой опорой.'),
    role:'Исходное направление проверки'})
  current?.forEach((d,i)=>rows.push({label:`Повторное окно ${i+1} · ${d.after.period}`,amount:d.after.cost,
    before:d.before.cost,after:d.after.cost,delta:signed(d.net),refs:d.after.refs,
    detail:`Версия ${ver(d.after)}. Сумма вкладов ниже равна разнице окна.`,role:'Разница с последней проверкой'},...drivers(d,i)))
  if(current) rows.push({label:'Стоимость меры в повторном цикле',amount:newFee===undefined?'':money(newFee),
    before:r.cost?.amount,after:run.cost?.amount,delta:reviewFee!==undefined&&newFee!==undefined?signed(newFee-reviewFee):undefined,
    refs:[],role:newFee===undefined?'Стоимость не подтверждена':'По указанному источнику продавца',
    detail:`Прежде: ${r.cost?.source??'источник не указан'}. Сейчас: ${run.cost?.source??'источник не указан'}.`})
  for(const item of run.changes??[]) rows.push({label:`Спорное исправление · ${item.old.period}`,amount:'',
    detail:`Принято: ${item.old.cost} (${ver(item.old)}); в новом XLSX: ${item.next.cost} (${ver(item.next)}).`,
    refs:item.next.refs,role:'Версия не принята'})
  const secondConcern=kind==='change'&&current&&current[1].net>z
  const focus=secondConcern?current[1].drivers.filter(d=>d.delta>z).sort((a,b)=>a.delta>b.delta?-1:1)[0]:main
  const refs=focus?.refs??trigger?.refs??[]
  const action=!run.next||run.issue?(run.issue??`Загрузите два полных окна начиная с ${run.firstStart}.`):
    !current?'Сначала сверьте контрольные суммы и знаки начислений и сторно.':
    kind==='cancel'&&(newFee===undefined||newFee>z)?'Сначала проверьте, не вернулись ли списания за отменённую меру. '+
      (refs[0]?`Затем сверяйте ${refs[0]}.`:''):
    !complete?'Подтвердите стоимость меры и данные целевого вклада. Рублёвый итог пока не показываем.':
    `Сначала проверьте ${label(focus?.kind??trigger!.kind)} ${secondConcern?'второго':`окна ${target+1}`}: ${refs[0]??'строки XLSX'}.`
  rows.push({label:'Изменение экономии против последней проверки',amount:complete?signed(change!):'',
    before:complete?money(reviewed!):undefined,after:complete?money(now!):undefined,delta:complete?signed(change!):undefined,
    refs,role:state,action,detail:complete?'Плюс означает экономию. Разница не доказывает причинный эффект.':'Общий итог не подтверждён.'})
  rows.push({label:'Экономия против исходной базы',amount:complete?signed(baseSaving!):'',refs,role:state,
    detail:'Не прибавлять повторно к изменению относительно последней проверки.'})
  if(kind==='change') rows.push({label:'Дополнительная экономия после доработки',amount:complete?signed(previousSaving!):'',refs,role:state,
    detail:'Сравнение с результатом до точечной доработки; часть экономии против исходной базы.'})
  return {title:returnRecoveryTitle,rows,action,note:`С ${run.firstStart}. Два сопоставимых окна; первые 7 дней расходов после возврата. `+
    'Сравниваем только связанные строки начислений и корректировок. Рост одного окна не скрываем уменьшением другого.'}
}
