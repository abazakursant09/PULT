import {demand87} from './demand87'
import type {Econ82} from './economy82'

const jan:Econ82 = {sku:'001',period:'2024-01-01/2024-01-31',qty:20,stock:5,refs:['Акт'],
  barcode:null,pack:null,name:null,sales:null,net:null,ads:null,logistics:null,refunds:null,
  missing:['Себестоимость'],unit:null,cogs:null,extra:null,profit:null,commission:null,
  storage:null,other:null,reason:'Нет себестоимости'}
const feb = {...jan,period:'2024-02-01/2024-02-29',qty:25}
const target = '2024-03-01/2024-03-31'
function estimate(rows:Econ82[], period=target) {
  const v = demand87(rows,period)
  if (typeof v === 'string') throw Error(v)
  if (v.low > v.base || v.base > v.high) throw Error('Порядок сценариев')
  return v
}
const short = estimate([feb,jan])
if (short.low !== 20 || short.base !== 23 || short.high !== 27 ||
    !short.note.includes('Сезонность не учтена') || !short.note.includes('Дни наличия'))
  throw Error('Короткая история, високосный февраль и поправка на длину месяца')
const later = {...jan,period:target,qty:9000,stock:0}
const partial = {...jan,period:'2024-02-01/2024-02-10',qty:800}
if (estimate([jan,later,partial,feb]).base !== short.base ||
    estimate([jan,feb],'2024-03-01/2024-03-07').base !== 5)
  throw Error('Будущие и неполные периоды не участвуют')
const fall = estimate([jan,{...feb,qty:8}])
if (fall.base !== 9 || !fall.note.includes('снизились')) throw Error('Снижение темпа')
const spike = estimate([jan,{...feb,qty:250}])
if (spike.base !== 20 || !spike.note.includes('разброс')) throw Error('Всплеск не задаёт базу')
for (const rows of [[jan],[jan,feb,feb],[jan,{...feb,stock:0}],[jan,{...feb,sku:'002'}],
  [jan,{...feb,pack:2}],[jan,{...feb,qty:null}],[jan,{...feb,refs:[]}]]) {
  if (typeof demand87(rows,target) !== 'string') throw Error('Нет подтверждения сопоставимости')
}
if (typeof demand87([jan,feb],'2024-02-30/2024-03-31') !== 'string') throw Error('Дата')
const years = Array.from({length:24},(_,i)=>{
  const start = new Date(Date.UTC(2022,i,1)), end = new Date(Date.UTC(2022,i+1,0))
  const period = start.toISOString().slice(0,10)+'/'+end.toISOString().slice(0,10)
  return {...jan,period,qty:end.getUTCDate()*(i%12===0 || i===23 ? 2 : 1)}
})
const season = estimate(years,jan.period)
if (season.base !== 47 || !season.note.includes('два прошлых года'))
  throw Error('Сезонный ориентир за два цикла')
