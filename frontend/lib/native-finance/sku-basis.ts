import {formatDriverMoney, skuMoneyCents, skuUnitPrice} from './money'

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
