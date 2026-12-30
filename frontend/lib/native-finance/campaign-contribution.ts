import {formatDriverMoney,skuMoneyCents,skuUnitPrice} from './money'

export type CampaignProof={
  id:string;period:string;spend:string;refs:string[];status:'hold'|'verified';action:string;cutoff?:string
  skus:{sku:string;retained:number;afterAds:string;adSpend:string;refs:string[]}[]
}

export function campaignContribution(row:CampaignProof, costs:Record<string,string>) {
  const spend=skuMoneyCents(row.spend)
  if(row.status!=='verified'||!row.skus.length||spend===null||spend<=BigInt(0)) return null
  let total=BigInt(0),allocated=BigInt(0)
  const seen=new Set<string>()
  for(const item of row.skus){
    const net=skuMoneyCents(item.afterAds),ads=skuMoneyCents(item.adSpend)
    const cost=skuUnitPrice(costs[item.sku]??'')
    if(!item.sku||seen.has(item.sku)||!item.refs.some(ref=>ref.trim())||
      !Number.isSafeInteger(item.retained)||item.retained<1||net===null||ads===null||cost===null) return null
    seen.add(item.sku)
    total+=net-cost*BigInt(item.retained) // R4 has already subtracted campaign spend.
    allocated+=ads
  }
  if(allocated!==spend) return null
  return {cents:total,amount:formatDriverMoney(total,true),
    label:total>BigInt(0)?'Окупилась':total===BigInt(0)?'В ноль':'Не окупилась'}
}
