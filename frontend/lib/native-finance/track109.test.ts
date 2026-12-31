import { track109 } from './track109'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const periods = ['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const row:Econ82 = {period:periods[1],sku:'01',pack:1,barcode:'001',name:null,qty:10,sales:2000,
  unit:100,cogs:1000,net:1250,extra:0,profit:250,stock:1,logistics:50,ads:null,other:null,
  commission:null,refunds:null,storage:null,reason:'',missing:[],refs:['Август']}
const make = (id:string):Group85 => ({shop:{id,periods,market:'ozon'} as Group85['shop'],
  duplicate:false,current:[row],before:new Map([['01',{...row,period:periods[0],refs:['Июль']}]])})
const budget = {cash:1150n,payments:100n,returns:100n,buffer:100n}
const a = make('A'), b = make('B')
const cards = track109([a,b],budget,{A:[0,0],B:[1,2]})
const limit = cards.find(c=>c.title.includes('вывода'))
const orders = cards.filter(c=>c.sku)
if (!limit || limit.store !== undefined || limit.amount!==50n || orders.length!==1 ||
    !orders[0].store || !orders[0].detail.includes(rub(25n)) ||
    !orders[0].detail.endsWith(' Источник: Июль; Август')) throw Error('Общий лимит и вклад на рубль')
if (!cards.some(c=>c.status==='fact' && c.detail.includes(rub(300n))) ||
    cards.filter(c=>c.amount!==null).length!==1) throw Error('Резерв учитывается один раз')
for (const cash of [50n,250n]) {
  const [gap] = track109([a],{...budget,cash},{A:[0,0]})
  if (gap.status!=='check'||gap.amount!==cash-300n||gap.title.includes('разрыва')!==(cash<100n))
    throw Error('Дефицит платежей отличается от нехватки резерва')
}
for (const result of [track109([a,a],budget,{}),track109([a],null,{}),
  track109([{...a,current:[row,row]}],budget,{}),track109([a],budget,{}),
  track109([{...a,before:new Map()}],budget,{A:[0,0]})]) {
  if (!result.some(c=>c.status==='hold') || result.some(c=>c.amount!==null))
    throw Error('Нет вывода при неполноте или дублях')
}
