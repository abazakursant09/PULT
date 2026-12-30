import {demand84,demandOption84} from './demand84'
import type {Econ82} from './economy82'

const a:Econ82 = {sku:'001',period:'2024-02-23/2024-02-29',barcode:'01',pack:2,name:null,
  qty:10,sales:10000,net:7000,ads:null,logistics:null,refunds:null,stock:20,refs:['Акт 1'],
  missing:[],unit:500,extra:0,cogs:5000,profit:2000,commission:null,storage:null,other:null,reason:''}
const b = {...a,period:'2024-03-01/2024-03-07',qty:8,sales:8800,net:6000,cogs:4000,refs:['Акт 2']}
const lines = demand84([a,b,{...a,sku:'002'}],'М1')
const [line] = lines
if (lines.length!==1 || line.status!=='model' || line.amount!==null || line.sku!=='001' ||
    line.store!=='М1') throw Error('Только текущие SKU')
for (const text of ['−20,00%','+10,00%','не прогноз','Остаток',' Источник: Акт 1; Акт 2'])
  if (!line.detail.includes(text)) throw Error(text)
const option = demandOption84(a,b)
if (option?.effect!==500n || option.stress!==0n || option.capital!==0n) throw Error('Условный прирост')
for (const patch of [{pack:1},{barcode:null},{qty:0},{sales:null},{refs:[]},{reason:'Нет сверки'},
  {period:'2024-02-29/2024-03-06'},{period:'2024-03-01/2024-03-08'},{period:'2024-02-30/2024-03-07'}]) {
  const changed = {...b,...patch}
  if (demand84([a,changed],'М1')[0].status!=='hold' || demandOption84(a,changed)!==null)
    throw Error('Несопоставимые данные')
}
if (demand84([b],'М1')[0].status!=='hold' || demand84([a,b,b],'М1')[0].status!=='hold')
  throw Error('Не хватает периода или повтор')
const empty = {...b,stock:0}
if (demandOption84(a,empty)!==null || !demand84([a,empty],'М1')[0].detail.includes('Нулевой остаток'))
  throw Error('Не обещать продажи без запаса')
