import type { Econ82 } from './economy82'
import { returns83 } from './returns83'
import { formatDriverMoney as rub } from './money'

const a:Econ82 = {sku:'001',period:'2026-02-01/2026-02-28',barcode:null,pack:null,name:null,
  qty:10,sales:90000,net:30000,ads:null,logistics:8900,refunds:50000,stock:null,
  refs:['Файл 1, лист 2, строка 3','Акт 4'],missing:[],unit:null,extra:null,cogs:null,
  profit:null,commission:null,storage:null,other:null,reason:'Нет себестоимости',
  returnCount83:2,returnFees83:301}
const old = {...a,period:'2026-01-01/2026-01-31',refs:['Прошлый акт'],returnFees83:999}
const [model,missing,...rest] = returns83([old,a,{...old,sku:'003'},{...a,sku:'002',returnFees83:null}],'shop')
if (rest.length || model.status !== 'model' || model.amount !== null || model.store !== 'shop' ||
    model.sku !== '001' || !model.detail.includes(rub(151n)) || !model.detail.includes(rub(301n)) ||
    !model.detail.endsWith(' Источник: '+a.refs.join('; '))) throw Error('Среднее за текущий период')
if (missing.status !== 'hold' || missing.amount !== null || !missing.action.includes('обратной логистики'))
  throw Error('Общая доставка и возврат выручки не заменяют расходы на возврат')
for (const change of [{returnCount83:0},{returnCount83:null},{returnCount83:1.5},
  {returnFees83:undefined},{returnFees83:-1},{returnFees83:2**53},{refs:[]}]) {
  const [r] = returns83([old,{...a,...change}],'shop')
  if (r.status !== 'hold' || r.amount !== null) throw Error('Нет подтверждения текущего периода')
}
for (const fees of [0,123]) {
  const [r] = returns83([{...a,returnCount83:1,returnFees83:fees}],'shop')
  if (r.status !== 'model' || !r.detail.includes(rub(BigInt(fees)))) throw Error('Один возврат и явный ноль')
}
const duplicate = returns83([a,a],'shop')
if (duplicate.length !== 1 || duplicate[0].status !== 'hold' || returns83([],'shop').length)
  throw Error('Одна карточка на SKU')
