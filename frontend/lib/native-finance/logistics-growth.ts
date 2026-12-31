import {formatDriverMoney,roundDriverDivision as round} from './money'
import {skuMoneyCents} from './money'
import type {SourceConflict} from './reconciliation-status'

export type LogisticsLine={
  label:string;before:string;after:string;refs:string[];action:string;note?:string
  countBefore?:number;countAfter?:number;unit?:string
}
export type LogisticsGrowth={
  comparisonBasis?:string
  period:string|null;note:string;emptyAction:string;rows:LogisticsLine[];total?:LogisticsLine;conflict?:SourceConflict;historical?:LogisticsGrowth
}
const zero=BigInt(0)
const count=(n:number|undefined)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>0?BigInt(n):null
function read(line:LogisticsLine){
  const before=skuMoneyCents(line.before),after=skuMoneyCents(line.after)
  if(before===null||after===null||!line.label||!line.refs.some(ref=>ref.trim())) return null
  const change=after-before, a=count(line.countBefore),b=count(line.countAfter)
  const split=a!==null&&b!==null&&line.unit?.trim()&&before>=zero&&after>=zero
    ? {baseline:round(b*before,a),beforeMean:round(before,a),afterMean:round(after,b)}:null
  const volume=split ? split.baseline-before : zero
  return {...line,beforeCents:before,afterCents:after,change,delta:formatDriverMoney(change,true),
    detail:split?{baseline:formatDriverMoney(split.baseline),volume:formatDriverMoney(volume,true),
      average:formatDriverMoney(after-split.baseline,true),
      beforeMean:formatDriverMoney(split.beforeMean),afterMean:formatDriverMoney(split.afterMean),
      lead:change>zero?(volume>=after-split.baseline?'count':'average'):null}:null}
}

export function logisticsGrowthView(input:LogisticsGrowth|undefined){
  if(!input) return null
  const total=input.total?read(input.total):null
  const seen=new Set<string>(),duplicates=new Set<string>()
  for(const row of input.rows){
    if(seen.has(row.label))duplicates.add(row.label)
    seen.add(row.label)
  }
  let rows=input.rows.filter(row=>!duplicates.has(row.label)&&row.label!==total?.label).flatMap(row=>{
    const line=read(row)
    return line?[line]:[]
  })
  const sum=(key:'beforeCents'|'afterCents'|'change')=>rows.reduce((value,line)=>value+line[key],zero)
  if(total&&(sum('beforeCents')>total.beforeCents||sum('afterCents')>total.afterCents||
    rows.some(row=>row.beforeCents<zero||row.afterCents<zero))) rows=[]
  const residual=total&&(!total.detail||rows.length)?total.change-sum('change'):null
  const first=[...rows].filter(row=>row.change>zero)
    .sort((a,b)=>a.change===b.change?a.label.localeCompare(b.label):a.change>b.change?-1:1)[0]
  let action=residual!==null&&residual>zero&&(!first||residual>first.change)
    ? input.emptyAction:first?.action??(total&&total.change>zero?(total.action||input.emptyAction):null)
  const headline=first??total
  if(action&&action!==input.emptyAction&&headline?.detail?.lead){
    action+=' '+(headline.detail.lead==='count'
      ? 'Сначала проверьте число однотипных операций.'
      : 'Сначала сравните средний расход и состав операций; это не подтверждение нового тарифа.')
  }
  return {...input,total,rows,first,action,residual:residual===null||residual===zero?null:formatDriverMoney(residual,true)}
}
