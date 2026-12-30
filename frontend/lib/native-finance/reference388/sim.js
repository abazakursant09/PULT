import {finance} from './money.js'
import {recovery} from './B.js'
export function scenarios(d){
 const b=d.periods[1]
 const cases=[],f=finance(d)[1]
 for(const k of [-10,10,20]){
 const qty=Math.round(b.sold*(100+k)/100)
 cases.push({name:'Продажи '+(k>0?'+':'')+k+'%',qty,delta:Math.round((b.sales+f.variable)*qty/b.sold)-f.fixed+f.rest-b.base})
 }
 for(const k of [-10,-5,5,10])cases.push({name:'Логистика '+(k>0?'+':'')+k+'%',qty:b.sold,delta:b.freight-Math.round(b.freight*(100+k)/100)})
 const possible=d.sku.filter(t=>t.p[0].q&&t.p[0].net>0&&t.net>0).map(t=>({t,delta:recovery(t).restored-t.net})).filter(t=>t.delta>0).sort((a,b)=>b.delta-a.delta)
 if(possible.length)cases.push({name:'Прежние начисления на штуку · '+possible.length+' SKU',qty:b.sold,delta:possible.reduce((s,x)=>s+x.delta,0)})
 return {cases:cases.sort((a,b)=>b.delta-a.delta),possible}
}
