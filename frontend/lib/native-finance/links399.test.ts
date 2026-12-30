import { focusPlan399, purchaseCap399 } from './links399'
import { cap68 } from './stock68'
import { plan67 } from './plan67'
import { cycle69 } from './cycle69'
import { portfolio69 } from './portfolio69'
import type { Item68 } from './input68'

const row:Item68={store:'А',market:'ozon',period:'2026-01',sku:'01',qty:10,net:500n,cost:100n,
  previous:800n,stock:3,incoming:5,days:10,missing:[],ads:0n,sales:1500n,group:null}
for (const stock of [null,0,3,8,11,-1,1.5]) {
  const item={...row,stock}
  if(purchaseCap399(item)!==cap68(item))throw Error('Лимиты остатков разошлись')
}
const pick={store:'А',sku:'01',units:2,spend:200n,gain:100n}
if(!portfolio69([row],1000n,30).some(r=>r.amount===200n) ||
   cycle69([row],[pick])[0].status!=='model')throw Error('Вычесть остаток и поставки один раз')
for(const change of [{missing:['Расходы']},{net:0n},{incoming:null},{stock:9},{qty:null}]){
  const item={...row,...change}
  if(portfolio69([item],1000n,30).some(r=>r.status==='model') ||
     cycle69([item],[pick]).some(r=>r.status==='model'))throw Error('Неподтверждённая партия')
}
const plan=plan67([row,{...row,sku:'02',previous:700n},{...row,store:'Б',previous:600n}])
const sorted=focusPlan399(plan)
if(sorted.length!==3 || sorted[0]!==plan[0] || sorted[1]!==plan[2] || sorted[2]!==plan[1] ||
   sorted[1].store!=='Б' || sorted[1].amount!==-100n)throw Error('Приоритет магазина без дублей и потери знака')

const stop={...plan[0],status:'hold' as const,amount:null,title:'Нужна сверка'}
const repeated=focusPlan399([...plan,plan[0],stop,stop])
if(repeated.length!==3 || !repeated.includes(stop) || repeated.includes(plan[0]) ||
   !repeated.includes(plan[2]))throw Error('Блокировка только своего магазина и SKU')
const check={...plan[0],status:'check' as const,amount:9999n}
const zero={...plan[0],sku:'00',amount:0n}
const ranked=focusPlan399([check,zero,plan[0],plan[0]])
if(ranked.length!==2 || ranked[0]!==plan[0] || ranked[1]!==zero)
  throw Error('Подтверждённый минус выше проверки; нулевой факт сохранён')
