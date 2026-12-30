import type {Group85} from './plan85'
import type {Econ82} from './economy82'
import {track89} from './track89'
import {formatDriverMoney as rub} from './money'

const old:Econ82 = {sku:'А',period:'2026-01-01/2026-01-10',sales:9000,qty:10,
  commission:1800,net:6500,cogs:5000,extra:0,profit:1500,unit:500,stock:20,refs:['Старый'],
  ads:null,refunds:null,storage:null,other:null,logistics:null,name:null,barcode:null,pack:null,missing:[],reason:''}
const now = {...old,period:'2026-02-01/2026-02-20',sales:10000,commission:2000,
  profit:2000,net:7000,refs:['Новый','Новый']}
const group:Group85 = {shop:{id:'М',label:'Тест',market:'ozon',count:2,revision:'1',
  periods:[old.period,now.period],lines:[],suggestions:{}},current:[now],before:new Map([['А',old]]),duplicate:false}
const run = (patch:Partial<Econ82>)=>track89([{...group,current:[{...now,...patch}]}],null,{})
const [model,fact] = run({})
if (model.status!=='model' || model.amount!==null || model.store!=='М' || model.sku!=='А' ||
    !model.detail.includes(rub(750n)) || !model.detail.includes('25,00%') ||
    !model.action.includes('−5%') || !model.detail.endsWith(' Источник: Новый')) throw Error('Порог цены и акция')
if (fact.status!=='fact' || !fact.title.includes(old.period) || !fact.action.includes('не доказывают') ||
    !fact.detail.includes(' Источник: Старый; Новый')) throw Error('Сравнение вклада в день, не сумм')
if (!run({profit:1999})[0].detail.includes(rub(751n))) throw Error('Округление порога вверх')
if (!run({profit:400})[0].action.includes('Не запускайте')) throw Error('Нулевой запас при скидке')
if (!run({stock:null})[0].action.includes('остаток')) throw Error('Нет запаса для акции')
if (!run({profit:-800})[0].detail.includes(rub(1100n))) throw Error('Убыток требует повышения цены')
for (const patch of [{commission:null},{commission:10000},{qty:0},{profit:null},{refs:[]},{pack:2}])
  if (!run(patch).some(c=>c.status==='hold')) throw Error('Нет базы')
for (const groups of [[group,group],[{...group,duplicate:true}],[{...group,current:[now,now]}]])
  if (track89(groups,null,{}).some(c=>c.status!=='hold')) throw Error('Повтор')
if (track89([],null,{}).length) throw Error('Пустой набор')
