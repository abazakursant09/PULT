import {waterfall401} from './waterfall401'
import {journal} from './journal241'
import type {PulseShop,ProfitSku} from './types'
const x={sales:20000,fee:0,delivery:0,ads:0,other:0,qty:2,previous:0,current:0,refunds:0}
const y={...x,previous:1,refunds:-10000}
const item:ProfitSku={sku:'А',unit:'шт',net:false,pair:[x,y]}
const shop:PulseShop={market:'wildberries',id:'demo',label:'Тест',revision:'1',count:1,lines:[],suggestions:{},profitBasis:[item],periods:['2026-04-01/2026-04-07','2026-04-08/2026-04-14']}
const row={item,ready:true,before:12000n,after:4000n,cost:5000n,beforeCost:4000n}
for(const [input,expected] of [[row,-6000n],[{...row,beforeCost:null},null],[{...row,beforeCost:5000n},null],[{...row,after:4001n},null]] as const){
 const {entry}=journal(shop,input)
 const results=waterfall401({shops:[shop],entries:[entry],goal:null,snapshot:null})
 if(results.length!==1||results[0].amount!==expected)throw Error(JSON.stringify(results,(_,v)=>typeof v==='bigint'?String(v):v))
}
