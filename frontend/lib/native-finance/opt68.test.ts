import type {Item68} from './input68'
import {opt68} from './opt68'

const a:Item68 & {cap:number} = {store:'A',sku:'01',period:'2026-01',net:13n,qty:1,
  cost:6n,sales:null,ads:null,previous:null,missing:[],market:'ozon',group:null,
  stock:null,incoming:null,days:null,cap:1}
const b = {...a,sku:'02',net:10n,cost:5n,cap:2}
// Жадный выбор 13/6 оставит 4 копейки и принесёт 13 вместо 20.
const plan = opt68([a,b],10n)
if (!plan || plan.length !== 1 || plan[0].sku !== '02' || plan[0].units !== 2 ||
    plan[0].gain !== 20n || plan[0].spend !== 10n) throw Error('Оптимум против жадного выбора')
const mixed = opt68([a,b],11n)
if (mixed?.length !== 2 || mixed.reduce((s,p)=>s+p.gain,0n) !== 23n) throw Error('Разделение бюджета')
const tie = opt68([a,{...b,net:13n,cap:1}],6n)
if (tie?.length !== 1 || tie[0].spend !== 5n) throw Error('При равном вкладе дешевле')
const rounded = opt68([{...a,qty:5,net:3n,cap:4}],24n)
if (rounded?.[0].gain !== 2n || rounded[0].units !== 4) throw Error('Округление по позиции')
const flat = opt68([{...a,qty:3,net:1n,cap:5}],30n)
if (flat?.[0].units !== 3) throw Error('Лишние единицы не нужны')
if (opt68([a,a],12n)?.length !== 1 || opt68([a,{...a,cap:2}],12n) !== null ||
    opt68([a,{...a,store:'B'}],12n)?.length !== 2) throw Error('Уникальность магазина и SKU')
if (opt68([{...a,net:null},{...b,qty:0}],20n)?.length !== 0 ||
    opt68([a],0n)?.length !== 0) throw Error('Нет доступных закупок')
const huge = 10n**25n
if (opt68([{...a,net:huge+1n,cost:huge}],huge)?.[0].gain !== huge+1n)
  throw Error('Точность копеек')
if (opt68([{...a,cap:1000000},{...b,cap:1000000}],6000000n) !== null)
  throw Error('Лимит сложности')
