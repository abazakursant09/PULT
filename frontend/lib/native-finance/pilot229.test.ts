import {pilot229} from './pilot229'
import type {Group85} from './plan85'
import type {Econ82} from './economy82'
import type {Insight} from './types250'

const old:Econ82={sku:'A',period:'2026-04-01/2026-04-30',barcode:'01',pack:1,name:null,
  qty:3,sales:3000,net:1800,cogs:1500,unit:500,extra:0,profit:300,ads:100,logistics:301,
  commission:300,refunds:0,storage:null,other:null,stock:5,refs:['Акт 1'],missing:[],reason:''}
const now={...old,period:'2026-05-01/2026-05-31',net:1200,profit:-300,logistics:501,refs:['Акт 2']}
const b={...now,sku:'B',ads:401,profit:200,net:1700}
const g:Group85={shop:{id:'М',label:'Тест',market:'ozon',revision:'1',count:2,
  periods:[old.period,now.period],lines:[],suggestions:{}},current:[now,b],duplicate:false,
  before:new Map([['A',old],['B',{...old,sku:'B'}]])}
const foreign:Insight={store:'Чужой',sku:'B',amount:null,status:'hold',title:'Нет',detail:'Нет',action:'Нет'}
const cards=pilot229(g,[[foreign]])
const [ads,ship]=cards
if(cards.length!==2 || ads.amount!==301n || ads.store!=='М' || ads.sku!=='B' ||
   !ads.title.includes('Реклама') || !ads.action.includes('контрольной')) throw Error('Приоритет и магазин')
if(ship.amount!==200n || !ship.action.includes('тариф') || !ship.action.includes('выше 2,01 ₽') ||
   !ship.action.includes('ниже 0,00 ₽') || !ship.detail.endsWith(' Источник: Акт 1; Акт 2') ||
   !ship.detail.includes(old.period) || !ship.detail.includes(now.period)) throw Error('Цель строже разницы')
const run=(patch:Partial<Econ82>)=>pilot229({...g,current:[{...now,...patch}]},[])[0]
const fee=run({commission:901,sales:6000})
if(fee.amount!==301n || !fee.title.includes('Комиссия') || !fee.action.includes('ставку'))
  throw Error('Рост выручки отделён от изменения ставки')
if(run({qty:6,sales:6000,logistics:602,ads:200,commission:600}).status!=='check')
  throw Error('Один объём не основание для снижения расхода')
for(const patch of [{pack:2},{profit:null},{refs:[]},{profit:-600,net:900},{net:1201}])
  if(run(patch).status!=='hold') throw Error('Нет безопасного плана')
if(pilot229({...g,current:[now,now]},[])[0].status!=='hold' ||
   pilot229(g,[[{...foreign,store:'М'}]])[0].sku!=='A') throw Error('Повтор или конфликт')
