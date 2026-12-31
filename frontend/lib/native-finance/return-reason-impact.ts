import {formatDriverMoney,roundDriverDivision,skuMoneyCents} from './money'

type Point={period:string;count:number;cost:string;version?:string;refs?:string[];debits?:string;credits?:string;debitRefs?:string[];creditRefs?:string[]}
type ReasonRow={sku:string;reason:string;known:boolean;recurring:boolean;count:number;refs:string[];
  cost?:string;action:string;series?:Point[];measureSeries?:Point[]}
export type ReturnReasons={rows:ReasonRow[];windows:{period:string;start:string;end:string;basis?:string}[];horizon:number;note:string}
export type ReturnAction={key:string;date:string;text:string}
export type ReturnImpact={label:string;detail:string;refs:string[];status:string;before?:string;after?:string;delta?:string}
export const returnReasonsTitle='Причины возвратов по XLSX'
export const returnImpactTitle='Расход после действия продавца'
export const reasonKey=(row:ReasonRow)=>JSON.stringify([row.sku,row.reason])

export function reasonLines(result:ReturnReasons) {
  return result.rows.map(row=>({label:`SKU ${row.sku} · ${row.reason}`,amount:row.cost??'',
    detail:`Связанных случаев: ${row.count}. `+
      (row.recurring?'Причина повторилась на разных продажах в соседних периодах. ':row.known?'Повторение этой причины по разным продажам не подтверждено. ':'')+
      (row.cost?'Подтверждённая обратная логистика.':'Расход по этой группе не подтверждён.'),
    refs:row.refs,action:row.action,role:row.known?'Причина указана в XLSX — не подтверждение дефекта':'Расход без подтверждённой причины'}))
}

export function returnImpact(reasons:ReturnReasons|undefined, action:ReturnAction):ReturnImpact|undefined {
  if(!reasons||!action.key||!action.date||!action.text.trim()) return undefined
  const row=reasons.rows.find(r=>r.known&&reasonKey(r)===action.key)
  const label=row?`SKU ${row.sku} · ${row.reason}`:'Изменение расходов'
  const decision=`Действие продавца: ${action.text.trim().slice(0,160)} (${action.date}). `
  const unknown=(why:string):ReturnImpact=>({label,status:'Сравнить нельзя',detail:decision+why,refs:row?.refs??[]})
  if(!row) return unknown('Выбранная причина или SKU не подтверждены новым комплектом.')
  const [before,after]=row.series??[]
  const [a,b]=reasons.windows
  if(!before||!after||!a||!b||before.period!==a.period||after.period!==b.period)
    return unknown('Нужны два равных закрытых периода с одной базой дат, явные причины и даты, покрывающие первые 7 дней после каждого возврата.')
  if(!/^\d{4}-\d{2}-\d{2}$/.test(action.date)||action.date<=a.end||action.date>b.start)
    return unknown('Действие должно разделять целые сопоставимые периоды; смешанные дни не сравниваем.')
  const left=skuMoneyCents(before.cost),right=skuMoneyCents(after.cost)
  const validCount=(n:number)=>Number.isSafeInteger(n)&&n>=0
  if(left===null||right===null||left<BigInt(0)||right<BigInt(0)||!validCount(before.count)||!validCount(after.count)
      || (before.count===0&&left!==BigInt(0)) || (after.count===0&&right!==BigInt(0)))
    return unknown('Контроль сумм не пройден.')
  const delta=right-left
  const change=delta<BigInt(0)?'Расход снизился':delta>BigInt(0)?'Расход вырос':'Расход не изменился'
  const perCase=before.count&&after.count?
    `На случай: ${formatDriverMoney(roundDriverDivision(left,BigInt(before.count)))} → ${formatDriverMoney(roundDriverDivision(right,BigInt(after.count)))}. `:''
  return {label,status:change,before:before.cost,after:after.cost,delta:formatDriverMoney(delta,true),refs:row.refs,
    detail:decision+`Первые ${reasons.horizon} дней после возврата; случаев: ${before.count} → ${after.count}. `+
      perCase+'Сравниваем расходы, не долю возвратов. Изменение не доказывает, что его вызвало действие продавца.'}
}
