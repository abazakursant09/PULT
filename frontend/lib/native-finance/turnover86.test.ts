import {turnover86,benchmark86} from './turnover86'
import type {Group85} from './plan85'
import type {Econ82,Shop82} from './economy82'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const first={id:'x',cost:6n,gain:12n,max:1,stock:1,demand:30,days:30,lead:2,lag:3,shipping:0n}
const lots=[first,{...first,id:'y',cost:5n,gain:9n,max:2}]
if(benchmark86(lots,10n,30)!==18n||benchmark86(lots,10n,5)!==0n)throw Error('exact horizon')
const now:Econ82={sku:'x',period:periods[1],stock:5,qty:30,unit:5000,profit:30000,net:180000,
  cogs:150000,extra:0,refs:['1'],missing:[],ads:0,refunds:0,logistics:0,commission:0,
  storage:0,other:0,pack:null,barcode:null,name:null,sales:180000,reason:''}
const g:Group85={shop:{id:'s',periods} as Shop82,current:[now],duplicate:false,before:new Map([['x',{...now,period:periods[0]}]])}
const cash={cash:100000n,payments:10000n,buffer:10000n,returns:5000n}
const terms={s:[3,5] as [number,number]}
const result=turnover86([g],cash,terms)
if(result[0].length!==3||result[2].length<2||result[0][0].amount!<=0n)throw Error('no cycles')
for(const v of [turnover86([g],cash,{}),turnover86([g,g],cash,terms),
  turnover86([g],{...cash,cash:25000n},terms)]){
  if(v[0][0].status!=='hold'||v[0][0].amount!==null)throw Error('unsafe')
}
const late=turnover86([g],cash,{s:[5,60]})
if(late[0][2].amount!==0n||late[0][1].amount!==0n)throw Error('unpaid')

