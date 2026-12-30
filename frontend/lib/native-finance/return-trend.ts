import {skuMoneyCents} from './money'

import type {ReturnReasons} from './return-reason-impact'

type TrendRow={sku:string;status:'isolated'|'cluster'|'same-sale'|'recurring'|'unknown';refs:string[];action:string;
  count?:number;cohorts?:number;cost?:string;peak?:string;refund?:string;refundLabel?:string;
  periods?:{period:string;count:number;cost:string}[];booked?:{period:string;cost:string}[]}
export type ReturnTrend={period:string;note:string;action:string;rows:TrendRow[];historical?:ReturnTrend;reasons?:ReturnReasons}
export const returnTrendTitle='Возвраты: разовый случай или повторение'
const labels={
  isolated:'Единичный случай за проверенный период',
  cluster:'Несколько случаев в одном периоде — повторение не доказано',
  'same-sale':'Те же исходные продажи — повторение на разных продажах не доказано',
  recurring:'Повторяющийся расход по разным продажам',
  unknown:'Повторяемость и сумма расходов не подтверждены',
}
export function returnTrendLines(view:ReturnTrend){
  return view.rows.map(row=>{
    const cost=skuMoneyCents(row.cost), zero=BigInt(0)
    const amounts=(row.periods??[]).map(part=>skuMoneyCents(part.cost))
    const supported=row.status!=='unknown'&&row.refs.length>0&&cost!==null&&cost>=zero&&!!row.periods?.length&&
      amounts.every(n=>n!==null)&&amounts.reduce<bigint>((a,n)=>a+(n??zero),zero)===cost&&
      row.periods.reduce((n,part)=>n+part.count,0)===row.count
    const description=supported?[
      `Случаев: ${row.count}; исходных продаж или платежей: ${row.cohorts}`,
      (row.periods??[]).map(p=>`${p.period}: ${p.count} случаев, ${p.cost}`).join('; '),
      `Самый дорогой случай: ${row.peak}`,
      `По периоду начисления: ${(row.booked??[]).map(p=>`${p.period}: ${p.cost}`).join('; ')}`,
      `${row.refundLabel}: ${row.refund} — отдельно, не расход на доставку`,
    ]:[]
    return {label:`SKU ${row.sku}`,amount:supported?row.cost??'':'',refs:row.refs,
      role:supported?'Подтверждённая обратная логистика — не прибыль и не сумма возврата':'Сумма не рассчитана',
      detail:[labels[supported?row.status:'unknown'],...description].join('. '),
      action:supported||row.status==='unknown'?row.action:view.action}
  })
}
