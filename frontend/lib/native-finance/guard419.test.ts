import { gate339 } from './gate339'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const period='2026-09-01/2026-09-30'
const valid:Econ82={sku:'А',period,qty:2,net:700,sales:1000,commission:100,logistics:100,ads:100,
  refunds:0,storage:0,other:0,unit:100,cogs:200,extra:0,profit:500,reason:'',
  stock:4,pack:null,barcode:null,name:null,refs:['Строка 1','Строка 2'],missing:[]}
function make(...current:Econ82[]):Group85 {
  return {shop:{id:'М',label:'М',market:'ozon',count:1,revision:'1',lines:[],suggestions:{},
    periods:['2026-08-01/2026-08-31',period],native81:current.map(r=>({...r}))},
    before:new Map(),current,duplicate:false}
}
function blocked(g:Group85) {
  const result=gate339(g)
  if (result.status!=='hold'||!result.blocking) throw Error('Недостоверная сверка не блокирует итог')
  return result
}
const missing={...valid,unit:null,cogs:null,extra:null,profit:null,reason:'Введите себестоимость'}
const under={...missing,sku:'Б',net:699}
const over={...valid,sku:'В',net:701,profit:501}
if (blocked(make(missing,under,over)).delta!==1n || blocked(make(over,under)).delta!==-1n)
  throw Error('Пропуск цены или встречная разница скрыл расхождение')
if (gate339(make(missing)).blocking || gate339(make(missing)).status!=='hold')
  throw Error('Запрос цены не равен конфликту начислений')
for (const refs of [[],[' '],['Строка 1'],['Строка 1','Другая строка']]) {
  const g=make(missing)
  g.current=[{...missing,refs}]
  blocked(g)
}
const absent=make(valid)
delete absent.shop.native81
blocked(absent)
const partial=make(missing)
partial.shop.partial={period,rows:[]}
blocked(partial)
for (const p of ['2026-09-01/2026-09-31','2026-08-31/2026-09-30','2026-09-30/2026-09-01']) {
  const g=make({...valid,period:p})
  g.shop.periods[1]=p
  blocked(g)
}
const swapped=make(valid,{...valid,sku:'Б'})
swapped.current=swapped.current.map((r,i)=>({...r,ads:i?99:101,commission:i?101:99}))
blocked(swapped)
if (gate339(make(valid)).status!=='fact') throw Error('Полные месяцы разной длины допустимы')
