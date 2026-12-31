import type {Econ82} from './economy82'
import {compute82, profit82} from './profit82'
import {formatDriverMoney as rub} from './money'

const a:Econ82 = {sku:'001',period:'2026-05-01/2026-05-31',barcode:null,pack:null,name:null,
  qty:2,sales:12000,net:8000,ads:600,logistics:900,refunds:300,stock:null,
  refs:['Файл 1','Файл 1','Акт 2'],missing:['Хранение'],unit:2000,cogs:4000,extra:300,
  profit:999,commission:500,storage:null,other:null,reason:''}
const old = {...a,period:'2026-04-01/2026-04-30',net:1,refs:['Архив']}
const [line,loss] = profit82([a,old,{...old,sku:'002',net:-500}], 'М1')
if (line.amount !== 3700n || line.status !== 'fact' || line.sku !== a.sku ||
    line.store !== 'М1' || line.detail.includes('Архив') || a.profit !== 999)
  throw Error('Последний период SKU, пересчёт без повторного списания и изменения входа')
for (const text of ['30,83%',rub(8000n),rub(4000n),rub(300n),rub(3700n),' Источник: Файл 1; Акт 2'])
  if (!line.detail.includes(text)) throw Error(text)
if (loss.amount !== -4800n || !loss.detail.includes('−40,00%')) throw Error('Отрицательные начисления')
for (const patch of [{net:null},{cogs:null},{extra:null},{reason:'Сверьте возврат'},{refs:[' ']},
  {extra:-1},{cogs:0.1},{net:-Number.MAX_SAFE_INTEGER}]) {
  const row = {...a,...patch}
  const [hold] = profit82([old,row],'М1')
  if (compute82(row).profit !== null || hold.amount !== null || hold.status !== 'hold' || !hold.action)
    throw Error('Нельзя использовать старый вклад при пропусках')
}
const zero = {...a,net:0,cogs:0,extra:0,sales:null,unit:null,qty:null}
if (compute82(zero).profit !== 0 || profit82([zero],'М1')[0].detail.includes('%'))
  throw Error('Нулевой вклад без доказательств маржи')
if (profit82([a,a],'М1')[0].amount !== null || profit82([],'М1').length)
  throw Error('Дубли и пустой набор')
