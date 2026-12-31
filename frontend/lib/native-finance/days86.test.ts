import {days86} from './days86'
import type {Cycle86, Shock86} from './types86'

const lot:Cycle86 = {id:'А',cost:500n,gain:100n,max:20,stock:5,demand:10,days:4,
  lead:3,lag:2,shipping:null}
const shock:Shock86 = {drop:20,delay:4,freight:0,returns:0}
const first = days86(lot,5,true,shock)
const next = days86(lot,5,false,shock)
if (first?.sale !== 8 || first.paid !== 14 || next?.sale !== 6 || next.paid !== 12)
  throw Error('Остаток только в первом заказе, задержка только для выплаты')
const immediate = days86({...lot,lead:0,lag:0},1,false,{...shock,drop:0,delay:0})
if (immediate?.sale !== 1 || immediate.paid !== 1) throw Error('Округление вверх при нулевых сроках')
if (days86(lot,20,false,{...shock,drop:99})?.sale !== 803)
  throw Error('Дробная скорость продаж не округляется')
for (const n of [0,-1,1.5,21,NaN,Infinity,2**53])
  if (days86(lot,n,true,shock) !== null) throw Error('Недопустимое количество')
for (const patch of [{stock:-1},{days:0},{demand:0},{lead:-1},{lag:1.2},{max:NaN}])
  if (days86({...lot,...patch},1,true,shock) !== null) throw Error('Недопустимые параметры партии')
for (const patch of [{drop:-1},{drop:100},{drop:101},{drop:0.5},{delay:-1},{delay:Infinity}])
  if (days86(lot,1,true,{...shock,...patch}) !== null) throw Error('Недопустимый сценарий')
const max = Number.MAX_SAFE_INTEGER
if (days86({...lot,max,stock:max,demand:max},max,true,shock)?.sale !== 13)
  throw Error('Точность при большом остатке')
if (days86({...lot,lag:max},1,false,shock) !== null) throw Error('Переполнение дня выплаты')
