import { track99 } from './track99'
import type { Econ82 } from './economy82'
import type { Group85 } from './plan85'

const periods=['2026-04-01/2026-04-30','2026-05-01/2026-05-31']
const row:Econ82={sku:'01',barcode:'001',pack:1,name:null,period:periods[1],qty:31,stock:5,
  unit:100,sales:6200,net:4650,cogs:3100,extra:0,profit:1550,storage:400,commission:null,
  ads:0,logistics:null,other:null,refunds:0,reason:'',missing:[],refs:['Текущий']}
function group(id:string,patch:Partial<Econ82>={}):Group85 {
  const item={...row,...patch}
  return {shop:{id,market:'ozon',label:id,periods,revision:'1',count:2,lines:[],suggestions:{}},
    duplicate:false,current:[item],before:new Map([[item.sku,{...item,period:periods[0],refs:['Прошлый']} ]])}
}
const budget={cash:1000n,payments:200n,returns:100n,buffer:100n}
const a=group('A'), b=group('B',{sku:'02',stock:40,refs:['Склад Б']})
const cards=track99([a,b],budget,{A:[2,1]})
const buy=cards.find(c=>c.store==='A')!, excess=cards.find(c=>c.store==='B')!
if (!cards[0].detail.includes('закупки 6,00 ₽') || buy.sku!=='01' || !buy.title.includes('6 шт.') ||
    !buy.detail.includes('2026-06-05') || !buy.action.includes('2026-06-03') ||
    !buy.action.includes('перенос 6 шт.') || !buy.detail.includes(' Источник: Прошлый; Текущий; Склад Б'))
  throw Error('Даты, резервы и замена закупки')
if (!excess.title.includes('9 шт.') || !excess.detail.includes('0,90 ₽') || !excess.action.includes('распродажу'))
  throw Error('Оценка хранения только излишка')
const late=track99([a],budget,{A:[30,0]})
if (late.length!==1 || late[0].status!=='hold' || !late[0].action.includes('не успевает'))
  throw Error('Не покупать потерянный спрос')
for (const rows of [track99([a,a],budget,{}),track99([a],null,{A:[2,1]}),
  track99([a],budget,{}),track99([group('A',{stock:null})],budget,{A:[1,1]}),
  track99([{...a,duplicate:true}],budget,{})]) {
  if (!rows.length || rows.some(r=>r.status!=='hold')) throw Error('Неподтверждённый план')
}
if (track99([a,group('B',{stock:40,pack:2})],budget,{A:[1,1]}).some(r=>r.action.includes('перенос')))
  throw Error('Разная упаковка')
const shared=track99([a,group('C')],budget,{A:[2,1],C:[2,1]})
if (shared.filter(c=>c.title.startsWith('К заказу')).length!==1) throw Error('Повтор бюджета')
