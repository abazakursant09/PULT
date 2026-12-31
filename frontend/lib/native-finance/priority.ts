import {adReviewView} from './ad-review'
import {logisticsGrowthView} from './logistics-growth'
import {skuMoneyCents} from './money'
import {promoFundingView} from './promo-funding'
import type {NativeFinancePreview} from './types'
import type {PriorityStatus} from './reconciliation-status'

type Priority = {
  section:'logistics'|'ads'|'promo'; label:string; amount?:string; period?:string; status:PriorityStatus
  action:string; measure:string; refs:string[]; confirmed:boolean
}

const zero=BigInt(0)
const adsMeasure='В следующем отчёте сравните рублёвый расход по этой статье после сторно.'
const promoMeasure='В следующем отчёте сверьте отдельную рублёвую сумму скидки за счёт продавца.'
const sources=(refs:string[])=>Array.from(new Set(refs.filter(ref=>ref.trim())))

export function financePreviewPriority(result:NativeFinancePreview):Priority|null {
  const logistics=logisticsGrowthView(result.logisticsGrowth)
  const ads=adReviewView(result.adReview)
  const promo=promoFundingView(result.promoFunding)

  const conflict = logistics?.conflict?.period && logistics.conflict.action.trim()
    ? {section:'logistics' as const, item:logistics.conflict}
    : ads?.conflict?.period && ads.conflict.action.trim()
      ? {section:'ads' as const, item:ads.conflict} : null
  if(conflict){
    return {section:conflict.section,label:conflict.section==='logistics'?'Сверка расходов на логистику':'Сверка расходов на рекламу',
      period:conflict.item.period,status:'source-conflict',action:conflict.item.action,
      measure:'Сверьте указанные составляющие отдельно: совпадения общего итога недостаточно.',
      refs:sources(conflict.item.refs),confirmed:false}
  }

  const missingAccruals=result.documentReview?.missingOzonAccrualPeriods
  if(missingAccruals?.length){
    return {section:'logistics',label:'Нужен отчёт по начислениям Ozon',status:'missing-data',
      period:missingAccruals.map(period=>period.replace('/',' — ')).join(', '),
      action:result.documentReview!.calculation,
      measure:'После загрузки проверьте, появились ли подтверждённые расходы и строки XLSX.',
      refs:[],confirmed:false}
  }

  const residual=skuMoneyCents(logistics?.residual)??zero
  const unallocated=residual>(logistics?.first?.change??zero)
  const delivery=unallocated?null:logistics?.first??logistics?.total
  const ad=ads?.first
  const logisticsChange=delivery&&delivery.afterCents>zero&&logistics?.action?.trim()?delivery.change:zero
  const adChange=ad&&ad.spentCents>zero&&ad.action.trim()?ad.delta??zero:zero

  // Logistics can show both windows while ads names just the current one.
  const logisticsWindow=logistics?.period?.split('→').pop()?.trim()
  const sameWindow=!!logisticsWindow&&logisticsWindow===ads?.period?.trim()
  if(delivery&&logistics?.action&&logisticsChange>zero&&(!sameWindow||logisticsChange>=adChange)){
    return {section:'logistics',label:delivery.label,amount:delivery.delta,action:logistics.action,
      status:'spend-increase',period:logistics.period??undefined,
      measure:`В следующем сопоставимом отчёте проверьте, как изменилась статья «${delivery.label}» относительно ${logisticsWindow ?? 'текущего периода'}.`,
      refs:sources(delivery.refs),confirmed:true}
  }
  if(ad&&ad.deltaText&&adChange>zero){
    return {section:'ads',label:ad.label,amount:ad.deltaText,action:ad.action,
      status:'spend-increase',period:ads?.period??undefined,
      measure:adsMeasure,refs:sources(ad.refs),confirmed:true}
  }

  // A current seller discount is a level, not a period-over-period spend change.
  // The promo view also carries loyalty and fees; seller funding alone does not make them discounts.
  const discount=promo?.rows.flatMap(row=>{
    const cents=skuMoneyCents(row.seller)
    return cents!==null&&cents>zero&&row.action.trim()&&/скидк|discount/i.test(row.label)&&
      !/балл|points?|комисси|commission|к[еэ]шб[еэ]к|cashback/i.test(row.label)?[{row,cents}]:[]
  }).sort((a,b)=>a.cents===b.cents
    ? a.row.label.localeCompare(b.row.label,'ru')||a.row.refs.join('\n').localeCompare(b.row.refs.join('\n'),'ru')||
      a.row.action.localeCompare(b.row.action,'ru')
    : a.cents>b.cents?-1:1)[0]?.row
  if(discount?.seller){
    return {section:'promo',label:discount.label,amount:discount.seller,action:discount.action,
      status:'seller-discount',period:promo?.period??undefined,
      measure:promoMeasure,refs:sources(discount.refs),confirmed:true}
  }

  const notice=promo?.notices.find(row=>row.action.trim()&&row.refs.length)??promo?.notices.find(row=>row.action.trim())
  const coverage:Priority[]=[]
  if(logistics?.emptyAction.trim()){
    coverage.push({section:'logistics',label:'Сверка расходов на логистику',action:logistics.emptyAction,
      status:'missing-data',period:logistics.period??undefined,
      measure:'В следующем отчёте сверьте суммы доставки по одной статье за два сопоставимых периода.',
      refs:sources(unallocated?[...(logistics.total?.refs??[]),...logistics.rows.flatMap(row=>row.refs)]:[]),confirmed:false})
  }
  if(ads?.emptyAction.trim()){
    coverage.push({section:'ads',label:'Сверка расходов на рекламу',action:ads.emptyAction,
      status:'missing-data',period:ads.period??undefined,
      measure:'В следующем отчёте проверьте наличие рублёвых расходов и сторно по одной статье за оба периода.',
      refs:sources(ad?.refs??[]),confirmed:false})
  }
  if(promo&&(notice?.action??promo.action).trim()){
    coverage.push({section:'promo',label:notice?.label||'Проверка финансирования скидок',
      status:'missing-data',period:promo.period??undefined,
      action:notice?.action??promo.action,measure:promoMeasure,refs:sources(notice?.refs??[]),confirmed:false})
  }
  return coverage.find(row=>row.refs.length>0)??coverage[0]??null
}
