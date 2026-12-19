import {formatDriverMoney, skuMoneyCents, skuUnitPrice} from './money'
import type {WbBasketSharedEvidence} from './wb-promo-basket-closure-types'

export type ReturnBasisRow = {
  key:string; sku:string; period:string; refs:string[]; gap?:string
  amount?:string; amountLabel?:string
  saleKey?:string; saleOn?:string; returnedUnits?:number
  wbCampaignId?:string
  charges?:{label:string;amount:string;refs:string[]}[]
}
export type WbCampaignCostLine = {sku:string;saleOn:string;soldUnits:number;returnedUnits:number}
export type WbDecisionEvent={key:string;kind:'sale'|'return'|'forward'|'reverse'|'withholding'|'compensation';sku:string;amount:string;ref:string}
export type WbCampaignSummaryRow = {id:string;sales:string|null;linkedWithholdings:string|null;
  balanceBeforeExpenses?:string;gap?:string;costBasis?:WbCampaignCostLine[];
  decisionEvidence?:{events:WbDecisionEvent[]};
  otherFees?:{withholdings:string|null;compensations:string|null;refs:string[];gap?:string};
  logistics?:{forward:string|null;reverse:string|null;balance?:string;gap?:string;refs:{forward?:string[];reverse?:string[]}}}
export type ReturnBasis = {note:string;rows:ReturnBasisRow[];
  wbRegularPeriods?:WbRegularPeriod[];
  wbRegularDocuments?:WbRegularDocument[];
  wbCampaignSales?:{key:string;id:string;sku:string;saleOn:string;ref:string}[];
  wbCampaignSummary?:{period:string|null;rows:WbCampaignSummaryRow[];
    unallocatedFees?:{period:string;ref:string;basketHoldSku?:boolean}[];shared?:WbBasketSharedEvidence}}
type WbPeriodScope={sku:string;start:string;end:string;document:string;campaignIds:string[]}
export type WbRegularDocument={document:string;start:string;end:string;status:'verified'|'missing-detail'|'unverified'}
export type WbRegularOperation={key:string;kind:'return'|'reverse';amount:string;ref:string;basis?:string}
export type WbRegularPeriod = WbPeriodScope & (
  {gap:'scope'|'promo'|'expenses'|'operations'|'returns'|'reverse'} |
  {beforeCost:string;days:{date:string;units:number;returnedUnits?:number}[];refs:string[];refCount:number;
    proof?:{through:string;sales:string;reports:{document:string;start:string;end:string;hash:string;refs:string[];operations?:WbRegularOperation[]}[]};
    returns?:{units:number;deduction:string;reverse:string}})

export function returnBasisRows(basis:ReturnBasis) {
  const keys=new Map<string,number>()
  for(const row of basis.rows) keys.set(row.key,(keys.get(row.key)??0)+1)
  return basis.rows.filter(row=>row.key && keys.get(row.key)===1 && row.sku && row.period && row.refs.some(ref=>ref.trim()))
}

export function refundAmount(row:ReturnBasisRow) {
  return row.amountLabel?.trim() && skuMoneyCents(row.amount)!==null ? row.amount : undefined
}

export function returnCharges(row:ReturnBasisRow) {
  return (row.charges??[]).filter(charge=>charge.label.trim() && skuMoneyCents(charge.amount)!==null &&
    charge.refs.some(ref=>ref.trim()))
}

export function historicReturnSource(row:ReturnBasisRow) {
  if(!row.saleKey || !row.saleOn || !/^\d{4}-\d{2}-\d{2}$/.test(row.saleOn) ||
    !row.returnedUnits || !Number.isSafeInteger(row.returnedUnits) || row.returnedUnits<1) return null
  const date=new Date(row.saleOn+'T00:00:00Z')
  if(!Number.isFinite(date.valueOf())||date.toISOString().slice(0,10)!==row.saleOn) return null
  return {key:JSON.stringify([row.saleKey,row.saleOn,row.sku]),day:row.saleOn,units:row.returnedUnits}
}

export function historicReturnCost(row:ReturnBasisRow, raw:string) {
  const sale=historicReturnSource(row), cents=skuUnitPrice(raw)
  return sale&&cents!==null ? formatDriverMoney(cents*BigInt(sale.units)) : null
}

export const returnFirstAction=(row:ReturnBasisRow)=>row.gap ??
  (historicReturnSource(row) ? 'Сверьте состояние товара отдельно от денежного возврата.' :
    'Подтвердите исходную продажу, дату и количество возвращённых единиц.')
