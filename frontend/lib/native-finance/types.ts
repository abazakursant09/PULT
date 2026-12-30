import type {LogisticsGrowth} from './logistics-growth'
import type {AdReview} from './ad-review'
import type {PromoFunding} from './promo-funding'
import type {SkuBasis} from './sku-basis'
import type {ReturnBasis} from './return-basis'
import type {SkuLogistics} from './sku-logistics'
import type {ReturnTrend} from './return-trend'
import type {SkuLogisticsChange} from './sku-logistics-change'
import type {CampaignProof} from './campaign-contribution'
import type {SkuPromoTerms} from './sku-promo-next'
import type {PromoFollowup} from './sku-promo-followup'
import type {AllocationObservation,PromoAllocation} from './sku-promo-allocation'

// The serializable preview subset. Private scenario drafts are not part of it.
export type PulseLine={key:string;title:string;before:number;after:number;ref:string;times:number;benchmark?:number;basis:(string|number|null)[];points:{period:string;before:number;after:number}[]}
export type Pulse={count:number;revision:string;periods:string[];lines:PulseLine[];suggestions:Partial<Record<Area,{target:number;times:number}>>;sourceNotes?:{delivery?:string;action?:string;missing?:string}}
export type ProfitPeriod=Record<'sales'|'refunds'|'fee'|'delivery'|'ads'|'other'|'qty'|'previous'|'current',number>
export type ProfitSku={sku:string;unit:string;net:boolean;direct?:boolean;pair:[ProfitPeriod,ProfitPeriod];trial?:import('./scenario').Trial|null;assortment?:import('./assortment').Supply|null}
export type PulseShop=Pulse&{productGroups?:{version:number;names:Record<string,string>};analysisPair?:unknown[]|null;id:string;label:string;market:string;costScope?:string;profitBasis?:ProfitSku[]|null;partial?:{period:string;rows:{sku:string;realization:string;realizationLabel:string;missing:string[]}[]}|null}
export type Area='ads'|'price'|'returns'|'stock'
export type Metric={key:string;value:number;count:number;price?:number;offer?:number;threshold?:number|null;spent?:number;locked?:number;left?:number;reason?:string;invested?:number;lot?:string;promo?:string}
export type Outcome={issue:string}|{delta:number;gap:number;after:Metric;period:string}
export type SavedSummary = {saved:string;periods:string[];files:number;delivery?:string[];basis?:string;
  pulse?:Pulse
  metrics?:Partial<Record<Area,Metric>>;goals?:Partial<Record<Area,number>>;outcomes?:Partial<Record<Area,Outcome>>;adSpend?:number
  comparable?:string[];totals?:string[][];revision?:string;eligible?:boolean;due?:string;hold?:string;days?:number;
  decision?:{kind:'warehouse'|'route'|'pack';target:number;cost:number;sku:string;actual?:number};
  result?:{observation:string;period:string;before:number;after:number;gross:number;net?:number;gap?:number}}
export type NativeFinancePreview = {
  historyRevision?:string
  history?:SavedSummary[]
  historyUnavailable?:boolean
  comparison?: import('../../components/stores/AccrualStatement').Comparison
  pilotSections?: {key:string;title:string;period?:string;note?:string;action?:string;
    lines:{label:string;amount:string;detail:string;refs:string[]}[]}[]
  ownerPlan?: import('./owner-plan').OwnerPlan
  documentReview?: NativeIntakeDocumentReview
  intake?: {periods:string[];files:number;reviewedFiles?:number;market?:string}
  logisticsGrowth?: LogisticsGrowth
  adReview?: AdReview
  campaignContribution?:CampaignProof[]
  promoFunding?: PromoFunding
  skuDiscountEffect?:SkuDiscountEffect[]
  skuPromoPlanFact?:SkuPromoPlanFact[]
  skuPromoTerms?:SkuPromoTerms[]
  skuPromoFollowup?:PromoFollowup[]
  skuPromoAllocation?:PromoAllocation
  skuPromoAllocationActual?:AllocationObservation
  skuBasis?: SkuBasis
  returnBasis?: ReturnBasis
  skuLogistics?: SkuLogistics
  skuLogisticsChange?:SkuLogisticsChange
  returnTrend?: ReturnTrend
}

export type SkuPromoPlanFact={
  sku:string;campaign:string;period:string;status:'hold'|'verified';action:string;
  rows:{label:string;amount:string;refs:string[]}[];
  plan?:string;fact?:string;delta?:string;cutoff?:string;soldPlan?:number;soldFact?:number;returnedFact?:number;refs?:string[]
}

export type SkuDiscountEffect={
  sku:string;period:string;status:'hold'|'verified';action:string;refs:string[];
  parts:{key:'seller'|'market'|'fee';label:string;accrued:string;reversed:string;net:string;refs:string[]}[];
  discount?:string;impact?:string;before?:string;after?:string
}

export type NativeIntakeDocumentReview = {
  calculation:string
  missingOzonAccrualPeriods?:string[]
  documents:{index:number;status:'checked'|'accepted'|'hold'|'duplicate';periods:string[];note:string}[]
}
