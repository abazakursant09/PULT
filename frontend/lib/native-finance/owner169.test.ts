import { owner169 } from './owner169'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const old:Econ82={sku:'A',period:'2026-04-01/2026-04-30',qty:10,sales:10000,net:7000,
  cogs:5000,profit:2000,unit:500,extra:0,ads:200,logistics:500,commission:1000,refunds:0,
  storage:null,other:null,stock:5,barcode:'001',pack:1,name:null,reason:'',missing:[],refs:['Акт 1']}
const now={...old,period:'2026-05-01/2026-05-31',qty:20,sales:30000,net:20000,cogs:10000,
  profit:10000,ads:400,logistics:1000,commission:3000,refs:['Акт 2','Акт 2']}
const g:Group85={shop:{id:'shop',label:'Тест',revision:'1',count:2,market:'ozon',
  periods:[old.period,now.period],lines:[],suggestions:{}},current:[now],before:new Map([['A',old]]),duplicate:false}
const run=(patch:Partial<Econ82>)=>owner169({...g,current:[{...now,...patch}]},[])[0]
if(run({}).amount!==null || run({}).status!=='check') throw Error('Рост объёма и цены не переплата')
const commission=run({commission:3101})
if(commission.amount!==101n || !commission.title.includes('Комиссия') ||
  !commission.detail.includes('средняя цена +10,00 ₽')) throw Error('Ставка отдельно от цены')
const delivery=run({logistics:1300,ads:699})
if(delivery.amount!==300n || !delivery.title.includes('Логистика') ||
   !delivery.detail.endsWith(' Источник: Акт 1; Акт 2')) throw Error('Приоритет без суммирования')
const b={...now,sku:'B',ads:901,refs:['Акт Б']}
const shops=owner169({...g,current:[b,{...now,logistics:1300}],
  before:new Map([...g.before,['B',{...old,sku:'B'}]])},[[{...delivery,sku:'B',store:'other',status:'hold'}]])
if(shops.length!==1 || shops[0].store!=='shop' || shops[0].sku!=='B' || shops[0].amount!==501n ||
  !shops[0].action.includes('контрольной')) throw Error('Одно действие магазина')
for(const patch of [{pack:2},{qty:0},{profit:null},{refs:[]},{logistics:null,commission:null,ads:null}])
  if(run(patch).status!=='hold') throw Error('Нет сопоставимости')
if(owner169({...g,duplicate:true},[])[0].status!=='hold') throw Error('Повтор')
