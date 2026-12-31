import {lot76} from './lot76'
import type {Quality76} from './quality76'
import {formatDriverMoney as rub} from './money'

const a:Quality76 = {sku:'001',period:'2026-02-01/2026-02-28',key:'1',reason:null,
  refund:50000,reverse:100,compensation:40000,refs:['Акт 1'],missing:[],lot:'А',
  supplier:'Тест',sold:10,review:null,damage:50,markdown:20,reimbursed:30,liable:false,options:[]}
const b = {...a,key:'2',lot:'Б',sold:20,reverse:600,refs:['Акт 2']}
const result = lot76([b,a,{...a,key:'3',refs:['Акт 3']},
  {...a,key:'4',period:'2026-01-01/2026-01-31',sold:1},
  {...a,key:'5',sku:'002',sold:1}],'магазин')
const [high,low,other] = result
if (result.length !== 3 || high.sku !== '001' || high.store !== 'магазин' ||
    high.status !== 'check' || high.amount !== 280n || low.amount !== 640n ||
    other.status !== 'fact') throw Error('Отдельные SKU и только последний период')
for (const part of ['2 из 10','20,00%','5,00%',rub(280n),rub(640n),' Источник: Акт 1; Акт 3; Акт 2'])
  if (!high.detail.includes(part)) throw Error(part + ': ' + high.detail)
if (lot76([a,{...b,sold:10}],'м').some(r=>r.status==='check')) throw Error('Равные доли')
for (const sold of [0,1,11,1.5]) {
  const [hold] = lot76([a,{...a,key:'6',sold}],'м')
  if (hold.status !== 'hold' || hold.amount !== null) throw Error('Противоречие продаж')
}
const max = Number.MAX_SAFE_INTEGER
if (lot76([{...a,reverse:max,damage:max}],'м')[0].amount !== BigInt(max)*2n-10n)
  throw Error('Точность копеек')
if (lot76([], 'м').length) throw Error('Пустой набор')
