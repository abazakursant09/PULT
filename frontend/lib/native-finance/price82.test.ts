import { price82 } from './price82'
import { formatDriverMoney as rub } from './money'
import type { Econ82 } from './economy82'

const row:Econ82 = {sku:'A',period:'2026-04-01/2026-04-30',barcode:null,pack:null,name:null,
  qty:3,sales:3000,net:1399,ads:500,logistics:null,refunds:null,stock:null,refs:['Файл 1','Акт'],
  missing:[],unit:500,extra:0,cogs:1500,profit:-101,commission:600,storage:null,other:null,reason:''}
const old = {...row,period:'2026-03-01/2026-03-31',profit:0,refs:['Старый']}
const result = price82([row,old],'М')
const [line] = result
if (result.length !== 1 || line.store !== 'М' || line.sku !== 'A' || line.status !== 'model' ||
    !line.detail.endsWith(' Источник: Файл 1; Акт') || !line.action.includes('Не складывайте'))
  throw Error('Только последний период, варианты не суммируются')
// 1000 + 101 / (3 × 0,8) = 1042,08…; порог округляется вверх.
for (const n of [1043n,399n,133n,34n,466n])
  if (!line.detail.includes(rub(n))) throw Error('Не найдено: '+n)
const [partial] = price82([{...row,commission:null,unit:null}],'М')
if (partial.status !== 'model' || partial.detail.includes('цена от') || !partial.detail.includes(rub(399n)))
  throw Error('Без комиссии остаётся лимит рекламы')
const [loss] = price82([{...row,profit:-1600,commission:3000}],'М')
if (loss.detail.includes('цена от') || !loss.detail.includes('нулевая себестоимость') ||
    !loss.detail.includes('без рекламы')) throw Error('Недостижимые пороги')
for (const change of [{profit:null},{qty:0},{reason:'Сверьте отчёт'}]) {
  const [hold] = price82([{...row,...change}],'М')
  if (hold.status !== 'hold' || hold.amount !== null) throw Error('Недостаточно данных')
}
const [zero] = price82([{...row,profit:0,commission:0,ads:0}],'М')
if (!zero.detail.includes(rub(1000n)) || !zero.detail.includes('не требуется'))
  throw Error('Явный ноль не означает пропуск')
