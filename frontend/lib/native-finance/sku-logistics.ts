import {skuMoneyCents} from './money'

export type SkuLogisticsRow={
  sku:string; refs:string[]; action:string; status:'crossed'|'deeper'|'reduced'|'no-drop'|'partial'
  forward?:string; reverse?:string; before?:string; after?:string; drag?:string; basis?:string
  operations?:{forward:number;reverse:number}
}
export type SkuLogistics={period:string|null; note:string; action:string; rows:SkuLogisticsRow[]; unmatched:number; historical?:SkuLogistics}
export const skuLogisticsTitle='Логистика по товарам'
export const skuLogisticsStatus={
  crossed:'Логистика обнулила остаток или увела его в минус',
  deeper:'Логистика увеличила уже существующий минус',
  reduced:'Логистика снизила остаток',
  'no-drop':'Подтверждённые операции не снизили остаток',
  partial:'Остаток не рассчитан: связь или полнота расходов не подтверждены',
}
export function skuLogisticsLines(proof:SkuLogistics){
  return proof.rows.flatMap(row=>{
    if(!row.sku.trim()) return []
    const number=(s:string|undefined)=>skuMoneyCents(s)
    const [before,forward,reverse,after,drag]=[row.before,row.forward,row.reverse,row.after,row.drag].map(number)
    const refs=row.refs.filter(ref=>ref.trim())
    const complete=row.status!=='partial'&&refs.length>0&&before!==null&&forward!==null&&reverse!==null&&
      after!==null&&drag!==null&&forward+reverse===drag&&before-drag===after
    const status=complete?row.status:'partial'
    const split=[forward!==null? `прямая доставка: ${row.forward}`:'',
      reverse!==null? `обратная доставка: ${row.reverse}`:''].filter(Boolean).join('; ')
    return [{label:`SKU ${row.sku}`,amount:complete?`${row.before} → ${row.after}`:'',
      refs,action:complete||row.status==='partial'?row.action:proof.action,
      detail:[skuLogisticsStatus[status],split&&`${split}${!complete?' (только связанные строки)':''}`,
        complete?`Влияние логистики: ${row.drag}. До логистики: ${row.basis}`:'',
        complete&&row.operations?`Связанные операции: начисления по продаже или платежу — ${row.operations.forward}, возвраты — ${row.operations.reverse}. Не количество единиц`:''].filter(Boolean).join('. '),
      ...(complete?{before:row.before,after:row.after,delta:row.drag}:{}),
      role:complete?'Остаток после логистики — не прибыль':'Неполное покрытие — остаток не показан'}]
  })
}
