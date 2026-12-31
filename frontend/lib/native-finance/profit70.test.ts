import type {Row70} from './input70'
import {profit70} from './profit70'

const a:Row70 = {store:'А',market:'ozon',sku:'001',period:'2026-01-01/2026-01-31',
  net:15000n,sales:30000n,qty:3,cost:2000n,ads:1000n,previous:null,missing:[],past:[]}
const b:Row70 = {...a,store:'Б',market:'wildberries',net:-3000n}
const [sum,profit] = profit70([a,b],['А','Б'],1000n,9000n,3000n)
if (sum.status !== 'fact' || sum.amount !== 12000n || profit.status !== 'fact' ||
    profit.amount !== -1000n) throw Error('Общие расходы вычитаются один раз из вклада обоих магазинов')
if (profit70([a,b],['А'],0n,0n,0n)[1].amount !== a.net) throw Error('Выбранный магазин и явные нули')
for (const costs of [[null,0n,0n],[0n,null,0n],[0n,0n,null],[0n,-1n,0n]] as const) {
  const [known,unknown] = profit70([a],['А'],costs[0],costs[1],costs[2])
  if (known.amount !== a.net || unknown.status !== 'hold' || unknown.amount !== null)
    throw Error('Неизвестные расходы не обнуляют вклад и не подтверждают прибыль')
}
for (const rows of [[a],[a,a,b],[a,{...b,net:null}],[a,{...b,missing:['Доставка']}],
  [a,{...b,period:'2026-02-01/2026-02-28'}],[a,{...b,sku:''}]]) {
  if (profit70(rows,['А','Б'],0n,0n,0n).some(r=>r.amount !== null || r.status !== 'hold'))
    throw Error('Нельзя подтверждать неполный или несопоставимый итог')
}
if (profit70([],[],0n,0n,0n)[1].amount !== null ||
    profit70([a],['А','А'],0n,0n,0n)[1].amount !== null ||
    profit70([{...a,period:'2026-02-30/2026-02-30'}],['А'],0n,0n,0n)[1].amount !== null)
  throw Error('Пустой выбор, повтор магазина или неверная дата')
const huge = 10n**24n
if (profit70([{...a,net:huge}],['А'],1n,0n,0n)[1].amount !== huge-1n)
  throw Error('Точность копеек')
