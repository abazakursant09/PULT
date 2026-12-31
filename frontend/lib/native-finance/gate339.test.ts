import { gate339 } from './gate339'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const period='2026-09-01/2026-09-30'
type Row=Econ82 & {noReturn82?:boolean}
const row:Row={period,sku:'001',pack:null,barcode:null,name:null,stock:8,qty:2,sales:22000,
  commission:2200,logistics:1600,ads:1200,storage:0,other:0,refunds:0,net:17000,
  unit:5000,cogs:10000,extra:200,profit:6800,reason:'',refs:['Акт 1'],missing:[]}
function group(...current:Row[]):Group85 {
  return {shop:{id:'A',label:'А',revision:'1',market:'ozon',count:1,periods:['2026-08-01/2026-08-31',period],
    lines:[],suggestions:{},native81:current},current,before:new Map(),duplicate:false}
}
const run=(change:Partial<Row>)=>gate339(group({...row,...change}))
if (run({}).status!=='fact' || run({returnFees83:200}).status!=='fact') throw Error('Двойное вычитание')
if (run({storage:null}).status!=='check' || run({sales:null}).status!=='check' ||
    run({commission:null}).status!=='check') throw Error('Неполная разбивка')
for (const patch of [{refs:[]},{extra:null},{unit:4000},{profit:6801},{reason:'Нет сверки'},
  {refunds:null},{net:null},{qty:0},{commission:-1},{refunds:1,noReturn82:true}])
  if (run(patch).status!=='hold') throw Error('Недостоверная база: '+JSON.stringify(patch))
const under={...row,net:16999,profit:6799}
const over={...row,sku:'002',net:17001,profit:6801}
const gap=gate339(group(under,over))
if (gap.status!=='hold'||gap.sku!=='001'||gap.delta!==1n||gate339(group(over)).delta!==-1n)
  throw Error('Не погашать встречные расхождения')
if (gate339(group({...row,sku:'x',storage:null},over)).status!=='hold') throw Error('Приоритет запрета')
if (gate339(group(row,row)).status!=='hold'||gate339({...group(row),duplicate:true}).status!=='hold'||
    gate339({...group(row),current:[over]}).status!=='hold'||gate339(group()).status!=='hold')
  throw Error('Охват и повторы')
const mass=Array.from({length:400},(_,i):Row=>{
  const qty=25+i%16+(i%2===0?4:-3), price=11000+1000*(i%6), net=(8500+900*(i%6))*qty
  return {...row,sku:String(100001+i),qty,sales:price*qty,net,commission:price/10*qty,
    logistics:800*qty,ads:600*qty,storage:null,other:null,refunds:null,noReturn82:true,
    cogs:5000*qty,extra:100*qty,profit:net-5100*qty,refs:['Строка '+i]}
})
if (gate339(group(...mass)).status!=='fact') throw Error('Синтетический Ozon mass87')
