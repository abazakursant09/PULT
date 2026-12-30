import {explain69} from './explain69'
import type {Item68,Saved68} from './input68'

const plan:Saved68 = {store:'А',sku:'001',period:'2026-01-01/2026-01-07',
  units:2,cost:100n,spend:200n,gain:200000n}
const row:Item68 = {store:plan.store,sku:plan.sku,period:'2026-01-08/2026-01-14',
  qty:2,cost:100n,previous:plan.gain,net:100000n,missing:[],sales:140000n,
  market:'ozon',group:null,stock:null,incoming:null,days:null,ads:null}
const key = JSON.stringify([plan.store,plan.sku])
const text = 'Вклад статей: доставка −1 200,00 ₽; реклама −50,00 ₽; продажи +250,00 ₽.'
const changes = new Map([[key,text]])
const result = explain69([row],[plan,plan],changes)
if (result.length !== 1 || result[0].amount !== -100000n || result[0].store !== plan.store ||
    result[0].sku !== plan.sku || !result[0].detail.includes(text) || !result[0].action.includes('доставок'))
  throw Error('Недобор с учётом компенсации и первая проверка крупнейшего минуса')

for (const patch of [{previous:null},{previous:199999n}]) {
  const [line] = explain69([{...row,...patch}],[plan],changes)
  if (line.amount !== -100000n || line.detail.includes(text) || line.action.includes('доставок'))
    throw Error('Прошлый вклад не совпал с планом')
}
if (explain69([row],[plan],new Map([[key,text.replace('250','251')]]))[0].detail.includes('Вклад статей'))
  throw Error('Статьи не сходятся с фактом')
for (const patch of [{store:'Б'},{qty:1},{cost:101n},{net:plan.gain},{net:null},{missing:['Комиссия']}]) {
  if (explain69([{...row,...patch}],[plan],changes).length) throw Error('Нет сверенного недобора')
}
if (explain69([row],[plan,{...plan,gain:1n}],changes).length ||
    explain69([row,row],[plan],changes).length) throw Error('Неоднозначные план или факт')
