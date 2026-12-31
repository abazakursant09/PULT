import {formatDriverMoney, skuMoneyCents, skuUnitPrice} from './money'
import type {SkuLogistics} from './sku-logistics'

export type SkuBasisRow = {
  sku:string
  realization:string
  realizationLabel:string
  refs:string[]
  missing:string[]
  realizationParts?:{sales:string;returns:string}
  platformResult?:string
  retainedUnits?:number
  costBlocked?:string
  expenseAudit?:{status:'verified';refs:string[];lines:{label:string;amount:string;counted:boolean;refs:string[]}[]}
}
export type SkuBasis = {period:string|null; rows:SkuBasisRow[]; note?:string}

export function skuBasisRows(basis:SkuBasis|undefined) {
  if (!basis?.period) return []
  const counts=new Map<string,number>()
  for(const row of basis.rows) counts.set(row.sku,(counts.get(row.sku)??0)+1)
  return basis.rows.filter(row=>row.sku.trim() && counts.get(row.sku)===1 &&
    skuMoneyCents(row.realization)!==null && row.refs.some(ref=>ref.trim()))
}

export function skuBasisAction(row:SkuBasisRow) {
  if(row.missing.length) return row.missing[0]
  if(row.costBlocked) return row.costBlocked
  if(!row.platformResult) return 'Сверьте удержания и сторно по этому товару.'
  if(!row.retainedUnits) return 'Уточните количество выкупленных единиц и связь возвратов с продажами.'
  return 'При желании укажите свою себестоимость, чтобы уточнить расчёт по этому товару.'
}

export function skuVerifiedLogistics(period:string|null, row:SkuBasisRow, logistics?:SkuLogistics) {
  if(!period||period!==logistics?.period) return null
  const rows=logistics.rows.filter(item=>item.sku===row.sku)
  if(rows.length!==1) return null
  const item=rows[0]
  const [income,before,after,forward,reverse,drag]=[
    row.realization,item.before,item.after,item.forward,item.reverse,item.drag,
  ].map(skuMoneyCents)
  const refs=item.refs.filter(ref=>ref.trim())
  if(item.status==='partial'||!refs.length||income===null||before!==income||after===null||
    forward===null||reverse===null||drag===null||forward+reverse!==drag||before-drag!==after) return null
  return {after:item.after!,forward:item.forward!,reverse:item.reverse!,drag:item.drag!,refs,action:item.action}
}

export function quoteSkuCost(row:SkuBasisRow, rawPrice:string, rawUnitsPerSku:string) {
  if(row.costBlocked || !row.retainedUnits || !Number.isSafeInteger(row.retainedUnits) || row.retainedUnits<1 ||
    !/^[1-9]\d{0,5}$/.test(rawUnitsPerSku.trim())) return null
  const price = skuUnitPrice(rawPrice)
  if(price===null) return null
  const amount=price*BigInt(rawUnitsPerSku.trim())*BigInt(row.retainedUnits)
  const platform=skuMoneyCents(row.platformResult)
  return {amount:formatDriverMoney(amount),
    contribution:platform===null||row.missing.length ? null : formatDriverMoney(platform-amount)}
}
