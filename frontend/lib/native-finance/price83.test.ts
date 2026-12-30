import {price83} from './price83'
import type {Econ82} from './economy82'
import {formatDriverMoney as rub} from './money'

const a:Econ82 = {sku:'001',period:'2026-05-01/2026-05-31',qty:10,sales:10000,commission:2000,
  cogs:4000,unit:400,net:6200,extra:400,profit:1800,reason:'',barcode:null,pack:null,name:null,
  ads:null,logistics:null,refunds:null,stock:null,storage:null,other:null,missing:[],refs:['Акт','Акт','Отчёт']}
const old = {...a,period:'2026-04-01/2026-04-30',refs:['Архив']}
const rows = price83([old,a,{...old,sku:'002'}],'М1')
const [line] = rows
if (rows.length !== 1 || line.store !== 'М1' || line.sku !== '001' || line.status !== 'model' ||
    line.amount !== null || !line.detail.endsWith(' Источник: Акт; Отчёт')) throw Error('Последний общий период')
// 440 коп. на шт. до прочих расходов 2200 коп. При пяти продажах вклад ровно ноль.
for (const text of [rub(1050n),rub(2200n),rub(400n,true),rub(1760n),rub(-40n,true),'не менее 6 шт.'])
  if (!line.detail.includes(text)) throw Error(text+': '+line.detail)
for (const patch of [{profit:null},{commission:null},{commission:10000},{qty:0},{cogs:null},
  {sales:null},{refs:[]},{reason:'Нет сверки'}]) {
  if (price83([old,{...a,...patch}],'М1')[0].status !== 'hold') throw Error('Не подставлять старые данные')
}
const [loss] = price83([{...a,cogs:9000,unit:900,profit:-3200}],'М1')
if (!loss.detail.includes('недостижим')) throw Error('Отрицательный вклад на штуку')
if (price83([a,a],'М1')[0].status !== 'hold' || price83([],'М1').length) throw Error('Повтор или пустой ввод')
