import {formatDriverMoney,skuMoneyCents} from './money'
import {nextPromoDecision,type SkuPromoTerms} from './sku-promo-next'
import type {SkuPromoPlanFact} from './types'

type Bound={market:string;store:string;sku:string;campaign:string;period:string}
type Outcome=Bound&(
  {status:'hold';reason:string} |
  {status:'executed';cutoff:string;result:string;prices:string[];retained:number;refs:string[]} |
  {status:'excluded';cutoff:string;charge:string;refs:string[]}
)
type Frozen=Bound&{
  sourceCampaign:string;sourcePeriod:string;kind:'repeat'|'reprice'|'exclude';ref:string;
  price?:string;target?:string
}
export type PromoFollowup={origin:SkuPromoPlanFact;originScope:Bound;terms:SkuPromoTerms;frozen:Frozen;outcome:Outcome}

export function reconcilePromoFollowup(review:PromoFollowup){
  const {origin,originScope,terms,frozen,outcome}=review
  const key=['market','store','sku','campaign','period'] as const
  const hold=(action:string)=>({status:'hold' as const,action})
  if(!frozen.ref.trim()||key.some(k=>!frozen[k]||frozen[k]!==outcome[k])||
    frozen.market!==originScope.market||frozen.store!==originScope.store||origin.sku!==originScope.sku||
    origin.campaign!==originScope.campaign||origin.period!==originScope.period||
    frozen.sku!==origin.sku||frozen.sourceCampaign!==origin.campaign||frozen.sourcePeriod!==origin.period||
    frozen.period!==`${terms.nextStart}/${terms.nextEnd}`)
    return hold('Новый XLSX относится к другому магазину, SKU, акции или периоду. Эффект не считаем.')
  const decision=nextPromoDecision(origin,terms)
  if(decision.kind!==frozen.kind)
    return hold('Исходные условия не воспроизводят зафиксированное решение R8. Проверьте прежнюю квитанцию.')
  if(outcome.status==='hold') return hold(outcome.reason)
  const refs=Array.from(new Set([frozen.ref,...outcome.refs]))
  if(!outcome.refs.length||outcome.cutoff<terms.nextEnd)
    return hold('Нет контрольных строк или завершённого среза возвратов следующей акции.')
  if(decision.kind==='exclude'){
    if(outcome.status!=='excluded'||skuMoneyCents(outcome.charge)!==BigInt(0))
      return hold('Исключение не подтверждено и реестр начислений надо сверить отдельно.')
    return {status:'excluded' as const, refs, charge:outcome.charge,
      action:'Сначала проверьте реестр участия и отсутствие начислений после закрытия периода. Экономию против неслучившейся акции не считаем.'}
  }
  const price=decision.kind==='reprice'?decision.alternative.price:decision.currentPrice
  const target=decision.kind==='reprice'?decision.alternative.result:decision.currentResult
  const threshold=decision.kind==='reprice'?decision.alternative.threshold:decision.threshold
  const plannedUnits=decision.kind==='reprice'?decision.alternative.retained:decision.retained
  const base=skuMoneyCents(target)
  if(outcome.status!=='executed'||base===null||frozen.price!==price||frozen.target!==target||!threshold||
    outcome.prices.length!==1||skuMoneyCents(outcome.prices[0])!==skuMoneyCents(price)||
    !Number.isSafeInteger(outcome.retained)||outcome.retained<0)
    return hold('Факт не подтвердил зафиксированную цену или условие участия. Сначала сверьте журнал цен и строки выкупа.')
  const fact=skuMoneyCents(outcome.result)
  if(fact===null) return hold('Не подтверждён рублёвый результат после себестоимости.')
  const delta=fact-base, retained=BigInt(outcome.retained)
  const covered=retained>=BigInt(threshold)&&fact>=BigInt(0)
  return {status:covered?(delta<BigInt(0)?'below-target' as const:'confirmed' as const):'not-covered' as const,refs,
    price,target:formatDriverMoney(base,true),fact:formatDriverMoney(fact,true),delta:formatDriverMoney(delta,true),
    plannedUnits,retained:outcome.retained,threshold,
    action:retained<BigInt(plannedUnits)?
      'Сначала сверьте недостающие выкупы и связанные возвраты на дату среза, затем сравните расходы на выкуп.':
      'Сначала сверьте фактическую цену и выкупы после возвратов; разница с планом не доказывает влияние цены на спрос.'}
}
