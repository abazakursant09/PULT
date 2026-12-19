import {formatDriverMoney} from './money'
import {skuMoneyCents} from './money'

export type PromoFunding = {
  period?: string
  note: string
  action: string
  rows: {label:string;payer:'seller'|'market'|'both'|'unknown';seller?:string;market?:string;refs:string[];action:string}[]
  compensationSubtotals?: {period:string;amount:string;refs:string[]}[]
}

export function promoFundingView(data?:PromoFunding|null) {
  if(!data || typeof data.note!=='string' || typeof data.action!=='string' || !Array.isArray(data.rows)) return null
  const rows=data.rows.flatMap(row=>{
    if(!row || typeof row.label!=='string' || !row.label.trim() || typeof row.action!=='string' ||
      !Array.isArray(row.refs) || !row.refs.length || row.refs.some(ref=>typeof ref!=='string'||!ref.trim())) return []
    const seller=typeof row.seller==='string'?skuMoneyCents(row.seller):null
    const market=typeof row.market==='string'?skuMoneyCents(row.market):null
    if((row.seller!==undefined&&seller===null)||(row.market!==undefined&&market===null)) return []
    if(row.payer==='both'?(seller===null||market===null)
      :row.payer==='seller'?(seller===null||market!==null)
      :row.payer==='market'?(market===null||seller!==null):true) return []
    const format=(value:bigint|null)=>value===null?null:formatDriverMoney(value)
    return [{label:row.label,action:row.action,refs:Array.from(new Set(row.refs)),seller:format(seller),market:format(market)}]
  })
  const notices=data.rows.flatMap(row=>row?.payer==='unknown'&&typeof row.label==='string'&&
    typeof row.action==='string'&&Array.isArray(row.refs)&&row.seller===undefined&&row.market===undefined
    ?[{label:row.label,action:row.action,refs:Array.from(new Set(row.refs.filter(ref=>typeof ref==='string'&&!!ref.trim())))}]:[])
  const compensationSubtotals=(Array.isArray(data.compensationSubtotals)?data.compensationSubtotals:[]).flatMap(row=>{
    if(!row||typeof row.period!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.period)||
      !Array.isArray(row.refs)||!row.refs.length||row.refs.some(ref=>typeof ref!=='string'||!ref.trim())) return []
    const amount=typeof row.amount==='string'?skuMoneyCents(row.amount):null
    return amount===null?[]:[{period:row.period,amount:formatDriverMoney(amount),refs:Array.from(new Set(row.refs))}]
  })
  return {period:typeof data.period==='string'?data.period:null,note:data.note,action:data.action,rows,notices,compensationSubtotals}
}
