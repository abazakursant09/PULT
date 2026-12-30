import { audit86 } from './audit86'
import { days86 } from './days86'
import { net86 } from './net86'
import type { Cycle86, Result86, Trade86 } from './types86'

const shock = {drop:0,delay:0,freight:0,returns:0}
const lot:Cycle86 = {id:'A',cost:100n,gain:25n,max:2,stock:0,demand:10,days:10,lead:0,lag:0,shipping:5n}
const lots = [lot,{...lot,id:'B'}]
function trade(order:number,first:boolean):Trade86 {
  const dates = days86(lot,2,first,shock)!
  return {id:'A',n:2,order,sale:order+dates.sale,paid:order+dates.paid,
    spend:200n,gain:2n*net86(lot,shock)!}
}
function ledger(trades:Trade86[],start=200n):Result86 {
  const gain = trades.reduce((s,t)=>s+t.gain,0n)
  return {policy:'roi',trades,gain,cash:start+gain,spent:trades.reduce((s,t)=>s+t.spend,0n)}
}
const a = trade(0,true)
const b = trade(a.paid,false)
const ok = ledger([b,a])
const check = (r:Result86,start=200n) => audit86(lots,start,b.paid,shock,r)
if (!check(ok) || !check(ledger([])) || ok.trades[0] !== b)
  throw Error('Выплата доступна в день нового заказа, вход не меняется')
if (check(ledger([a,{...a,id:'B'}])) || !check(ledger([a,{...a,id:'B'}],400n),400n))
  throw Error('Общий остаток для разных партий')
if (check(ledger([a,a],400n),400n) || check(ledger([a,trade(a.paid-1,false)],400n),400n))
  throw Error('Повтор и пересечение циклов одного товара')
for (const change of [{id:'X'},{n:0},{n:1.5},{n:3},{sale:a.sale+1},{paid:a.paid+1},
  {order:-1},{spend:199n},{gain:a.gain+1n}]) {
  if (check(ledger([{...a,...change}]))) throw Error('Неверная сделка')
}
for (const change of [{gain:ok.gain+1n},{cash:ok.cash-1n},{spent:ok.spent+1n}]) {
  if (check({...ok,...change})) throw Error('Не сходятся итоги')
}
if (audit86([lot,lot],200n,b.paid,shock,ok) || audit86(lots,200n,b.paid-1,shock,ok))
  throw Error('Неоднозначный ID или выход за горизонт')
