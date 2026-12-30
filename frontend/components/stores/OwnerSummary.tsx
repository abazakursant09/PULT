import {formatDriverMoney as rub,skuUnitPrice} from '@/lib/native-finance/money'

type Summary={period:string;contribution:bigint|null;shared:bigint;costs:string[];complete:boolean;issues:string[]}

export function OwnerSummary({period,contribution,shared,costs,complete,issues}:Summary){
 const fixed=skuUnitPrice(costs[0]??''), tax=skuUnitPrice(costs[1]??'')
 const result=contribution!==null&&fixed!==null&&tax!==null?contribution-shared-fixed-tax:null
 const needs=[...issues]
 if(contribution===null&&!issues.length)needs.push('Проверьте цены и количество по SKU')
 if(fixed===null)needs.push('Укажите расходы периода')
 if(tax===null)needs.push('Укажите налоги')
 if(!complete&&!issues.length)needs.push('Подтвердите полноту данных')
 return <div aria-label="Расчёт собственника" className="space-y-1 py-2 border-t text-sm">
   <h3 className="font-semibold text-xl">{result===null?'Прибыль пока не рассчитана':(needs.length?'По известным операциям: ':'Прибыль собственника: ')+rub(result)}</h3>
   <p>{period.replace('/',' — ')} · После себестоимости {contribution===null?'—':rub(contribution)}
   {shared!==BigInt(0)&&' · Вне SKU '+rub(-shared,true)} · Прочие расходы {fixed===null?'—':rub(-fixed,true)} · Налоги {tax===null?'—':rub(-tax,true)}</p>
   {!!needs.length&&<p>{needs.join('. ')}. {result!==null?'Это не чистая прибыль. ':''}Проверьте вкладку «Себестоимость».</p>}
 </div>
}
