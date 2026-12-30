import { candidate85 } from './candidate85'
import type { Econ82 } from './economy82'

const old:Econ82 = {sku:'001',period:'2026-01-01/2026-01-07',barcode:'01',pack:1,name:null,
  qty:11,sales:3300,net:1660,ads:null,logistics:null,refunds:0,stock:2,refs:['Акт 1'],missing:[],
  unit:100,extra:0,cogs:1100,profit:560,commission:null,storage:null,other:null,reason:''}
const now:Econ82 = {...old,period:'2026-01-08/2026-01-14',qty:12,sales:3600,net:1920,
  stock:3,cogs:1200,profit:720,refs:['Акт 2']}
const lot = candidate85(now,old)
if (typeof lot === 'string' || lot.sku !== '001' || lot.max !== 6 || lot.cost !== 100n ||
    lot.gain !== 50n || lot.demand !== 11 || lot.stock !== 3)
  throw Error('Сначала снизить спрос на 10%, затем вычесть остаток. Вклад округлять вниз.')
const smaller = candidate85({...now,qty:9,cogs:900,net:1169,profit:269},old)
if (typeof smaller === 'string' || smaller.gain !== 29n || smaller.demand !== 9 || smaller.max !== 5)
  throw Error('Меньший объём и вклад могут быть в текущем периоде')
for (const change of [{unit:null},{unit:101},{profit:null},{profit:0},{profit:5,net:1205},
  {qty:null},{stock:0},{stock:9},{stock:null},{barcode:'02'},{pack:2},{refs:[]},
  {period:old.period},{period:'2026-01-05/2026-01-11'},{sku:'002'}]) {
  const reason = candidate85({...now,...change},old)
  if (typeof reason !== 'string' || !reason.trim()) throw Error('Ожидалась причина отказа: '+JSON.stringify(change))
}
if (typeof candidate85(now) !== 'string' || typeof candidate85(old,now) !== 'string' ||
    typeof candidate85(now,{...old,profit:-1}) !== 'string' ||
    candidate85(now,{...old,reason:'Сверьте возвраты.'}) !== 'Сверьте возвраты.')
  throw Error('Нужен подтверждённый сопоставимый прошлый период')
