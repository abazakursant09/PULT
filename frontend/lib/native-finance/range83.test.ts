import type { Econ82 } from './economy82'
import { range83 } from './range83'

const a:Econ82 = {sku:'A',period:'2026-03-01/2026-03-31',barcode:null,pack:null,name:null,
  qty:10,sales:10000,net:6000,ads:null,logistics:null,refunds:null,stock:3,refs:['Март'],
  missing:[],unit:500,extra:0,cogs:5000,profit:1000,commission:null,storage:null,other:null,reason:''}
const b = {...a,period:'2026-04-01/2026-04-30',refs:['Апрель']}
const loss = {net:4900,profit:-100}
const [growth] = range83([a,b,{...a,sku:'Старый'}],'S')
if (growth.store !== 'S' || growth.sku !== 'A' || growth.amount !== null ||
    !growth.title.includes('развитие') || !growth.detail.endsWith(' Источник: Март; Апрель'))
  throw Error('Положительная стабильная маржа, источники двух периодов')
const title = (x:Econ82,y:Econ82) => range83([y,x],'S')[0].title
if (!title(a,{...b,sales:20000,profit:1500,net:6500}).includes('исправить') ||
    !title(a,{...b,...loss}).includes('исправить')) throw Error('Падение маржи или первый убыток')
if (!title({...a,...loss},{...b,...loss}).includes('распродажу') ||
    !title({...a,...loss},{...b,...loss,stock:0}).includes('вывод')) throw Error('Убытки и остаток')
for (const rows of [[b],[a,b,b],[a,{...b,pack:2}],[a,{...b,stock:null}],[a,{...b,qty:0,sales:0,stock:0}],
  [{...a,profit:null},b],[a,{...b,reason:'Нет сверки'}]]) {
  const cards = range83(rows,'S')
  if (cards.length !== 1 || cards[0].status !== 'hold' || cards[0].amount !== null)
    throw Error('Без подтверждения нет рекомендации')
}
if (range83([a,b,{...a,sku:'Старый'}],'S').length !== 1) throw Error('Только текущие товары')
