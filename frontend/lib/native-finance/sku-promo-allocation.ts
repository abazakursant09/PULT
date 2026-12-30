import {formatDriverMoney,skuMoneyCents} from './money'
import {promoUnitMargin} from './sku-promo-next'
import {reconcilePromoFollowup,type PromoFollowup} from './sku-promo-followup'

type Party={market:string;store:string;sku:string}
type Pool={id:string;units:number;reserve:number;ref:string}
type Link=Party&{poolId:string;ref:string}
type Option=Party&{
  id:string;priorCampaign:string;priorPeriod:string;price:string;cap:string;support:string;cost:string;other:string;
  fixed:string;budgetUse:string;commissionBps:number;feeBase:'buyer'|'seller';units:number;base:number;low:number;
  from:string;end:string;arrival:string;fees:string[];ref:string;afterExclusionRef?:string
}
type Charge={id:string;amount:string;ref:string}
type ActualRoute=Party&{id:string;batch:string;received:number;result:string;budgetUse:string;ref:string;linkRef:string}
export type AllocationObservation={id:string;from:string;end:string;target:string;routeIds:string[];
  rows:ActualRoute[];charges:Charge[];ref:string}
export type PromoAllocation={
  id:string;from:string;end:string;budget:string;ref:string;pools:Pool[];links:Link[];options:Option[];
  charges:Charge[];current:string[];
}
type Candidate={option:Option;pool:Pool;budget:bigint;base:bigint;low:bigint;refs:string[]}
const z=BigInt(0)
const fmt=(n:bigint)=>formatDriverMoney(n,true)
const cash=(n:bigint)=>formatDriverMoney(n)
const cents=skuMoneyCents
const count=(n:number)=>Number.isSafeInteger(n)&&n>=0
const validDate=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(Date.parse(s)).toISOString().slice(0,10)===s
const party=(p:Party)=>JSON.stringify([p.market,p.store,p.sku])
const keysUnique=(rows:{id:string}[])=>rows.every(r=>r.id.trim())&&new Set(rows.map(r=>r.id)).size===rows.length
const uniq=(values:string[])=>Array.from(new Set(values.filter(s=>s.trim())))

export function choosePromoAllocation(input:PromoAllocation,reviews:PromoFollowup[]){
  const {pools,links,options,charges}=input
  const budget=cents(input.budget)
  const hold=(reason:string)=>({status:'hold' as const,reason})
  if(!input.id.trim()||!input.ref.trim()||budget===null||budget<z||!validDate(input.from)||!validDate(input.end)||
     input.from>input.end||![pools,options,charges].every(keysUnique)||options.length>16||
     pools.some(p=>!p.ref.trim()||!count(p.units)||!count(p.reserve)||p.reserve>p.units))
    return hold('Нет подтверждённого общего лимита, запаса, окна или однозначного списка вариантов.')
  const fees=new Map(charges.map(c=>[c.id,{...c,value:cents(c.amount)}]))
  const routeHolds:{id:string;reason:string}[]=[]
  const candidates:Candidate[]=[]
  for(const option of options){
    const same=links.filter(link=>party(link)===party(option))
    const link=same.length===1?same[0]:undefined
    const pool=link?pools.find(p=>p.id===link.poolId):undefined
    const origins=reviews.filter(r=>party(r.frozen)===party(option)&&r.frozen.campaign===option.priorCampaign&&r.frozen.period===option.priorPeriod)
    const old=origins.length===1?origins[0]:undefined
    const outcome=old?reconcilePromoFollowup(old):undefined
    const [price,cap,support,cost,other,fixed,spend]=[option.price,option.cap,option.support,option.cost,
      option.other,option.fixed,option.budgetUse].map(cents)
    const fail=(reason:string)=>routeHolds.push({id:option.id,reason})
    if(!pool||!link?.ref.trim()) {fail('Нет однозначной связи с общим складским SKU.');continue}
    if(!old||!outcome||outcome.status==='hold'||outcome.status==='not-covered'||old.outcome.status==='hold'||
      !validDate(old.outcome.cutoff)||option.from<=old.outcome.cutoff){
      fail('Нет принятых результатов предыдущего цикла и среза возвратов.');continue
    }
    if(outcome.status==='excluded'&&!option.afterExclusionRef?.trim()){
      fail('SKU исключён. Нет отдельного подтверждения изменившихся условий для возврата в акцию.');continue
    }
    if(!option.ref.trim()||![option.from,option.end,option.arrival].every(validDate)||
      option.from<input.from||option.end>input.end||option.from>option.end||option.arrival>option.from||
      ![option.units,option.base,option.low].every(count)||option.units===0||option.low>option.base||option.base>option.units||
      price===null||cap===null||support===null||cost===null||other===null||fixed===null||spend===null||
      price<=z||price>cap||[support,cost,other,fixed,spend].some(n=>n<z)||spend<fixed||
      !count(option.commissionBps)||option.commissionBps>=10000||!['buyer','seller'].includes(option.feeBase)||
      option.fees.some(k=>{const f=fees.get(k);return !f||f.value===null||f.value<z||!f.ref.trim()})){
      fail('Не подтверждены цена, объём, срок поставки, расходы или общая плата по варианту.');continue
    }
    const margin=promoUnitMargin(price,support,cost,other,BigInt(option.commissionBps),option.feeBase)
    candidates.push({option,pool,budget:spend,base:margin*BigInt(option.base)-fixed,low:margin*BigInt(option.low)-fixed,
      refs:uniq([option.ref,link.ref,pool.ref,...outcome.refs])})
  }
  const evaluate=(selected:Candidate[])=>{
    const destinations=new Set<string>(),used=new Map<string,number>(),chargeIds=new Set<string>()
    let spend=z,base=z,low=z,units=0
    for(const c of selected){
      const {option,pool}=c, target=party(option)
      if(destinations.has(target))return null
      destinations.add(target)
      const next=(used.get(pool.id)??0)+option.units
      if(next>pool.units-pool.reserve)return null
      used.set(pool.id,next)
      units+=option.units
      spend+=c.budget;base+=c.base;low+=c.low
      for(const id of option.fees)chargeIds.add(id)
    }
    let shared=z
    for(const id of chargeIds)shared+=fees.get(id)!.value!
    spend+=shared;base-=shared;low-=shared
    if(spend>budget)return null
    return {selected,used,units,spend,base,low,shared,feeRefs:Array.from(chargeIds).map(id=>fees.get(id)!.ref)}
  }
  const currentIds=new Set(input.current)
  const baseline=evaluate(candidates.filter(r=>currentIds.has(r.option.id)))
  const current=baseline&&input.current.length===currentIds.size&&baseline.selected.length===currentIds.size?baseline:null
  let best=evaluate([])!, cautious=best
  const ordered=[...candidates].sort((a,b)=>a.option.id.localeCompare(b.option.id))
  const scenarioKey=(x:typeof best)=>x.selected.map(y=>y.option.id).join('\0')
  const better=(a:typeof best,b:typeof best,metric:'base'|'low')=>
    a[metric]!==b[metric]?a[metric]>b[metric]:a.spend!==b.spend?a.spend<b.spend:a.units!==b.units?a.units<b.units:scenarioKey(a)<scenarioKey(b)
  for(let mask=1;mask<(1<<ordered.length);mask++){
    const choice=evaluate(ordered.filter((_,i)=>Boolean(mask&(1<<i))))
    if(!choice)continue
    if(choice.low>=z&&better(choice,best,'base'))best=choice
    if(better(choice,cautious,'low'))cautious=choice
  }
  const show=(a:typeof best,name:string)=>({
    name,base:fmt(a.base),low:fmt(a.low),budget:cash(a.spend),remaining:cash(budget-a.spend),shared:cash(a.shared),
    delta:current?fmt(a.base-current.base):null,
    routes:a.selected.map(c=>({id:c.option.id,market:c.option.market,sku:c.option.sku,pool:c.pool.id,
      units:c.option.units,price:c.option.price,base:fmt(c.base),low:fmt(c.low),refs:c.refs})),
    reserves:pools.map(p=>({id:p.id,free:p.units-p.reserve-(a.used.get(p.id)??0),protected:p.reserve})),
    refs:uniq([input.ref,...a.feeRefs,...a.selected.flatMap(c=>c.refs)]),
  })
  return {status:routeHolds.length?'partial' as const:'verified' as const,routeHolds,
    current:current?show(current,'Текущий план'):null, best:show(best,'Предложенный план'),
    cautious:show(cautious,'Осторожный план'),
    action:best.selected.length?
      'Сначала сверьте запас, даты и расход по выбранным маршрутам; отложенные варианты не считайте подтверждёнными.':
      'Оставьте товар в резерве до появления подтверждённого сценария с положительным вкладом.'}
}

export function auditPromoAllocation(input:PromoAllocation, plan:ReturnType<typeof choosePromoAllocation>, fact:AllocationObservation){
  const hold=(reason:string)=>({status:'hold' as const,reason})
  if(plan.status==='hold'||fact.id!==input.id||fact.from!==input.from||fact.end!==input.end||!fact.ref.trim()||
    cents(fact.target)!==cents(plan.best.base)||!keysUnique(fact.rows)||!keysUnique(fact.charges))
    return hold('Новый комплект не относится к зафиксированному плану и периоду.')
  const expected=plan.best.routes
  const ids=new Set(fact.routeIds)
  if(!expected.length||ids.size!==expected.length||fact.routeIds.length!==ids.size||fact.rows.length!==ids.size||
    expected.some(r=>!ids.has(r.id))||new Set(fact.rows.map(r=>r.batch)).size!==fact.rows.length)
    return hold('Не подтверждены все отобранные партии. Итог по общему плану не считаем.')
  let actual=z,spend=z
  const refs=[fact.ref]
  const contributions:{label:string;amount:bigint;refs:string[]}[]=[]
  for(const record of fact.rows){
    const option=input.options.find(o=>o.id===record.id), chosen=expected.find(r=>r.id===record.id)
    const result=cents(record.result),outlay=cents(record.budgetUse)
    if(!option||!chosen||party(option)!==party(record)||record.received!==chosen.units||!record.batch.trim()||
      !record.ref.trim()||!record.linkRef.trim()||result===null||outlay===null||outlay<z)
      return hold('Нужны привязка партии к SKU и подтверждённые количество и суммы по выбранному маршруту.')
    actual+=result;spend+=outlay
    contributions.push({label:`Маршрут ${record.id}`,amount:result-cents(chosen.base)!,refs:[record.ref,record.linkRef]})
    refs.push(record.ref,record.linkRef)
  }
  const expectedCharges=new Set(input.options.filter(o=>ids.has(o.id)).flatMap(o=>o.fees))
  if(fact.charges.length!==expectedCharges.size||fact.charges.some(c=>!expectedCharges.has(c.id)))
    return hold('Не подтверждён полный список общих расходов по отобранным маршрутам.')
  for(const charge of fact.charges){
    const amount=cents(charge.amount)
    if(amount===null||amount<z||!charge.ref.trim())return hold('Общий расход не подтверждён.')
    spend+=amount;actual-=amount;refs.push(charge.ref)
    const planned=input.charges.find(c=>c.id===charge.id)!
    contributions.push({label:`Общий расход ${charge.id}`,amount:cents(planned.amount)!-amount,refs:[planned.ref,charge.ref]})
  }
  const delta=actual-cents(plan.best.base)!
  if(contributions.reduce((sum,c)=>sum+c.amount,z)!==delta) return hold('Расклад факта не сошёлся с разницей до копейки.')
  const first=[...contributions].sort((a,b)=>a.amount<b.amount?-1:a.amount>b.amount?1:a.label.localeCompare(b.label))[0]
  return {status:'verified' as const,actual:fmt(actual),spend:cash(spend),target:plan.best.base,
    delta:fmt(delta),refs:uniq(refs),contributions:contributions.map(c=>({...c,amount:fmt(c.amount)})),
    action:first.amount<z?`Сначала проверьте «${first.label}»: вклад ${fmt(first.amount)}. Откройте строки партии и проверьте выкупы и связанные возвраты.`:
      'Сверьте фактические партии с зафиксированным планом.'}
}
