import type {Econ82} from './economy82'
import {basis88,bridge88} from './bridge88'

const old:Econ82 = {sku:'001',period:'2026-01-01/2026-01-31',qty:2,sales:2000,commission:200,
  logistics:100,refunds:20,net:1680,ads:null,stock:null,unit:500,cogs:1000,extra:0,profit:680,
  barcode:null,pack:null,name:null,storage:null,other:null,reason:'',missing:[],refs:['Акт 1']}
const now = {...old,period:'2026-02-01/2026-02-28',qty:4,sales:4800,commission:480,
  logistics:280,refunds:120,net:3920,cogs:2000,profit:1920}
const actual = {...now,period:'2026-03-01/2026-03-31',qty:8,sales:9200,commission:920,
  logistics:400,refunds:240,net:7640,cogs:4000,extra:10,profit:3630}
const plan = JSON.parse(JSON.stringify(basis88(old,now,10,4100n)))
if (plan.sales !== '11000' || plan.logistics !== '600') throw Error('Средние суммы на единицу')
const delta = bridge88(plan,actual)
const sum = (parts:Record<string,bigint>) => Object.values(parts).reduce((a,b)=>a+b,0n)
if (delta['Объём'] !== -820n || delta['Цена'] !== 400n || delta['Комиссия'] !== -40n ||
    delta['Логистика'] !== 80n || delta['Возвраты'] !== -80n ||
    delta['Расходы вне отчёта'] !== -10n || delta['Прочие изменения'] !== 0n || sum(delta) !== -470n) throw Error('Сверка отклонения')
const partial = bridge88(basis88({...old,commission:null},now,10,4100n),{...actual,refunds:null})
if ('Комиссия' in partial || 'Возвраты' in partial || sum(partial) !== -470n)
  throw Error('Нет подстановки нулей')
for (const qty of [null,0,3]) {
  const large = -(10n**24n+1n)
  const parts = bridge88(basis88(old,now,7,large),{...actual,qty,profit:-12})
  if (sum(parts) !== -12n-large) throw Error('Точность с отрицательным вкладом')
}
if (Object.keys(bridge88(plan,{...actual,profit:null})).length ||
    Object.keys(bridge88(plan,{...actual,sku:'002'})).length) throw Error('Нет сопоставимого факта')
if (sum(bridge88(basis88(old,now,0,0n),actual)) !== 3630n) throw Error('Нулевой план')
