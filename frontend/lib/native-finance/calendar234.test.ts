import {calendar,finishCalendar} from './calendar234'
import {localDay} from './control229'
import {optimize} from './optimize233'
import {options} from './options228'
import type {Input} from './types228'

const today=localDay()
const tomorrow=new Date(Date.parse(today)+86400000).toISOString().slice(0,10)
const config={calendar:'yes',asof:today,opening:'800',floor:'100',
  incomes:JSON.stringify([{id:'payment',date:today,kind:'receipt',label:'WB',amount:40000}]),
  extra:JSON.stringify([{name:'Аренда',sum:'300',date:today}])}
const cal=calendar(config,[],0,70000)!
if(cal.decision.limit!==40000||cal.decision.short!==30000||cal.decision.date!==tomorrow)throw Error('Перенос')
const input:Input={budget:cal.decision.limit,terms:{A:{enabled:true,minimum:0,freight:0,free:null}},
  rates:[{supplier:'A',article:'1',unit:'шт',minimum:1,price:7000,ref:'test'}],
  needs:[{product:'X',unit:'шт',qty:10,parts:[{market:'ozon',store:'1',sku:'1',qty:10,net:12000,target:1000}],
    offers:[{supplier:'A',article:'1',qty:5,defects:0,available:2,packing:0,confirmed:true}]}]}
const {plan}=optimize(input.needs.map(n=>options(n,input)),input,30,0,0)
if(plan.cost!==35000||plan.orders[0].lines[0].qty!==5)throw Error('Сокращение')
const result=finishCalendar(cal,plan.cost)!
if(result.owner.safe!==5000||result.windows.some(w=>w.gap!==0))throw Error('Вывод')
let failed=false
try{calendar({...config,asof:'2001-01-01'},[],0,0)}catch{failed=true}
if(!failed)throw Error('Устаревший остаток')

