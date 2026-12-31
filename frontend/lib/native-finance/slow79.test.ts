import type { Decision79, Plan79 } from './business79'
import { formatDriverMoney as rub } from './money'
import { slow79 } from './slow79'

const a:Decision79 = {store:'A',market:'Первая',sku:'01',product:'P',stock:9,forecast:6,
  shared:0,buy:0,cost:200,net:300,capacity:10,pay:'2026-05-01',history:[],season:100,
  pastPlan:0,pastActual:0,pastProfit:0,expectedProfit:0,idle:12,refs:['Склад','Тариф','Склад'],
  exits:[{name:'Уценка',value:85},{name:'Выкуп',value:120}]}
const b = {...a,store:'B',market:'Вторая',idle:45,stock:7}
const c = {...a,store:'C',stock:2,shared:2,buy:2,idle:90}
const plan:Plan79 = {lanes:[a,b,c],budget:10,opening:100,reserve:90,flows:[],pool:{P:2}}
const result = slow79(plan,[a,b,c])
const [summary,first,last] = result
if (result.length !== 3 || summary.store !== 'A' || summary.amount !== 480n ||
    first.store !== 'B' || first.amount !== 120n || last.store !== 'A' || last.amount !== 360n)
  throw Error('Отдельные остатки магазинов, один вариант на избыток, приоритет простоя')
if (!last.title.includes('Выкуп') || !last.detail.includes(rub(255n)) ||
    !last.detail.includes(rub(-240n,true)) || !last.detail.endsWith(' Источник: Склад; Тариф'))
  throw Error('Возврат денег не равен прибыли')
if (a.exits[0].value !== 85 || plan.budget !== 10 || plan.pool.P !== 2 || c.buy !== 2)
  throw Error('Сценарий не меняет план')
for (const exits of [[],[{name:'Списание',value:0}]]) {
  const [total,line] = slow79(plan,[{...a,exits}])
  if (line.amount !== null || total.amount !== null || line.status !== 'check') throw Error('Нет возврата денег')
}
const large = Number.MAX_SAFE_INTEGER
if (slow79(plan,[{...a,exits:[{name:'Выкуп',value:large}]}])[1].amount !== 3n*BigInt(large))
  throw Error('Точность копеек')
if (slow79(plan,[{...a,stock:a.forecast}]).length !== 1) throw Error('Нет избытка')
