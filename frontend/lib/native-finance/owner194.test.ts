import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import { forecast87, pinKey87 } from './forecast87'
import { revision87 } from './score87'
import { owner194 } from './owner194'
import { formatDriverMoney as rub } from './money'

const period='2026-08-01/2026-08-31'
const r:Econ82={sku:'A',period,profit:200,net:300,cogs:100,extra:0,unit:100,qty:1,sales:400,
  commission:100,ads:0,logistics:0,storage:0,refunds:0,other:0,reason:'',missing:[],refs:['Акт'],
  name:null,stock:2,pack:1,barcode:'01'}
const july='2026-07-01/2026-07-31'
const g:Group85={shop:{id:'М',costScope:'test',market:'ozon',periods:[july,period]} as Group85['shop'],
  before:new Map(['A','B','C'].map(sku=>[sku,{...r,sku,period:july,refs:['Акт июля']}])) ,
  current:[r,{...r,sku:'B'}],duplicate:false}
const p={store:'М',sku:'A',target:period,pack:1,barcode:'01',low:'0',base:'100',high:'150'}
function run(saved:typeof p[]) {
  const snapshot=saved.map(plan=>({...plan,start:july.slice(-10),
    scope:JSON.stringify([g.shop.costScope,g.shop.market,g.shop.id,plan.sku]),
    revision:revision87(g.before.get(plan.sku)!)}))
  const disk={getItem:(k:string)=>k===pinKey87(g.shop,period)?JSON.stringify(snapshot):null}
  const sections=[...Array.from({length:26},()=>[]),...forecast87([g],disk)]
  sections[29].push({...sections[28][0],store:'Другой'})
  return owner194(g,sections,disk)[0]
}
const card=run([p,{...p,sku:'B',base:'250',high:'300'},{...p,sku:'C'}])
for(const s of ['2 из 3','За диапазоном: 1',rub(25n,true),rub(75n),' Источник: Акт'])
  if(!card.detail.includes(s))throw Error(s)
if(card.status!=='check'||card.amount!==null||!card.action.includes('SKU A'))throw Error('Проверка выброса')
if(!run([]).detail.includes('Нет зафиксированного')||!run([{...p,sku:'C'}]).detail.includes('нет сопоставимого'))
  throw Error('Разные причины отказа')
if(run([p,p]).status!=='hold')throw Error('Дубликаты снимка')
