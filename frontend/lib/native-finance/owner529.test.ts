import { owner529 } from './owner529'
import type { Shop82 } from './economy82'
import type { Insight } from './types250'

const periods=['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const shop=(id:string):Shop82=>({id,label:id,market:'ozon',periods,count:2,revision:'1',lines:[],suggestions:{}})
const a=shop('А'), b=shop('Б')
const fact=(store:string,amount:bigint):Insight=>({store,status:'fact',title:'Итог',amount,detail:periods[1],action:''})
const sections=Array.from({length:144},()=>({name:'',rows:[] as Insight[]}))
const big=9007199254740993n
sections[131].rows=[fact(a.id,big+5n),fact(b.id,0n)]
sections[143].rows=[fact(b.id,-10n),fact(a.id,big),fact('Другой',900n)]
const result=owner529([a,b],sections)
if (result.amount!==big-10n || result.store || result.status!=='fact' ||
    !result.detail.includes('не итоговая прибыль') || !result.action.includes('один раз')) throw Error('Промежуточный итог')
function blocked(shops:Shop82[]) {
  const r=owner529(shops,sections)
  if (r.amount!==null || r.status!=='hold') throw Error('Неподтверждённый итог')
}
blocked([])
blocked([a,a])
blocked([a,{...b,partial:{period:periods[1],rows:[]}}])
blocked([a,{...b,periods:[periods[0],'2026-05-01/2026-05-30']}])
blocked([{...a,periods:['2026-02-30/2026-03-01',periods[1]]}])
for (const i of [131,143]) {
  const rows=sections[i].rows
  sections[i].rows=[...rows,rows[0]]
  blocked([a,b])
  sections[i].rows=rows.slice(1)
  blocked([a,b])
  sections[i].rows=[{...rows[0],status:'hold'},...rows.slice(1)]
  blocked([a,b])
  sections[i].rows=[{...rows[0],detail:periods[0]},...rows.slice(1)]
  blocked([a,b])
  sections[i].rows=rows
}
sections[143].rows=[fact(a.id,0n),fact(b.id,0n)]
if(owner529([a,b],sections).amount!==0n)throw Error('Подтверждённый ноль')
sections[143].rows[1]=fact(b.id,1n)
blocked([a,b])
