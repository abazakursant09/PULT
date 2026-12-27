import type {LogisticsGrowth} from './logistics-growth'
import type {AdReview} from './ad-review'
import type {PromoFunding} from './promo-funding'
import type {SkuBasis} from './sku-basis'
import type {ReturnBasis} from './return-basis'

// The serializable preview subset. Private scenario drafts are not part of it.
export type NativeFinancePreview = {
  ownerPlan?: import('./owner-plan').OwnerPlan
  documentReview?: NativeIntakeDocumentReview
  intake?: {periods:string[];files:number;reviewedFiles?:number}
  logisticsGrowth?: LogisticsGrowth
  adReview?: AdReview
  promoFunding?: PromoFunding
  skuBasis?: SkuBasis
  returnBasis?: ReturnBasis
}

export type NativeIntakeDocumentReview = {
  calculation:string
  documents:{index:number;status:'checked'|'accepted'|'hold'|'duplicate';periods:string[];note:string}[]
}
