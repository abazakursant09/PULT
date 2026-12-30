import {track129} from './track129'
import type {Group85} from './plan85'
import type {Econ82} from './economy82'

const periods=['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const row:Econ82={sku:'01',barcode:'01',pack:10,name:null,period:periods[1],qty:30,stock:3,
  sales:9000,net:6000,profit:3000,unit:100,cogs:3000,extra:0,storage:null,other:null,
  commission:null,logistics:0,ads:0,refunds:0,reason:'',refs:['Акт'],missing:[]}
const rule={min:4,pack:3,refs:['Прайс']}
function group(id:string,min:number|null=4,profit=3000):Group85 {
  const r={...row,profit,net:3000+profit,supplier129:min===null?undefined:{...rule,min}}
  return {shop:{id,market:'ozon',label:id,periods,count:2,revision:'1',lines:[],suggestions:{}},
    current:[r],before:new Map([[r.sku,{...r,period:periods[0]}]]),duplicate:false}
}
const a=group('A'), b=group('B',4,4500)
const budget={cash:1000n,payments:200n,returns:100n,buffer:100n}
const first=[[],[],[],[],[],[]]
const cards=track129([a,b],budget,{A:[1,3],B:[1,3]},first)
const order=cards.find(r=>r.title.includes('Приоритет'))
if (!order || order.store!=='B' || !order.title.includes('6 шт.') ||
    !order.detail.includes(' Источник: Акт; Прайс') || !order.detail.includes('День 0: 6,00 ₽'))
  throw Error('Приоритет, минимум, кратность и общий бюджет')
const calendar=cards.find(r=>r.title.includes('Календарь'))
if(!calendar || !calendar.detail.includes('День 0: +0,00 ₽ − 6,00 ₽ → 0,00 ₽') ||
   !calendar.detail.includes('День 15: +15,00 ₽')) throw Error('Повтор только после выплаты')
const unknown=track129([group('A',null)],budget,{A:[0,0]},first)
if(!unknown.some(r=>r.status==='hold' && r.action.includes('кратность')) ||
    unknown.some(r=>r.title.includes('Приоритет'))) throw Error('Упаковка не условие заказа')
for(const blocked of [track129([a,a],budget,{},first),track129([a],null,{},first),
  track129([a],budget,{},first),track129([a],budget,{A:[0,91]},first),
  track129([group('A',25)],budget,{A:[0,0]},first)]) {
  if(!blocked.length || blocked.some(r=>r.status==='model')) throw Error('Неподтверждённый план')
}
