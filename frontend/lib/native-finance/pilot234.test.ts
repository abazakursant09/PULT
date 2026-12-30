import { pilot234 } from './pilot234'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

const old:Econ82 = {sku:'01',period:'2026-04-01/2026-04-30',qty:3,sales:3000,net:2000,
  unit:500,cogs:1500,extra:0,profit:500,stock:5,logistics:301,ads:100,commission:300,
  refunds:0,storage:null,other:null,barcode:'001',pack:1,name:null,refs:['Акт 1'],missing:[],reason:''}
const now = {...old,period:'2026-05-01/2026-05-31',qty:5,sales:6000,net:3200,cogs:2500,
  profit:700,logistics:450,ads:200,commission:600,refs:['Акт 2','Акт 2']}
const g:Group85 = {shop:{id:'A',label:'Тест',market:'ozon',periods:[old.period,now.period],
  count:2,revision:'1',lines:[],suggestions:{}},current:[now],before:new Map([[old.sku,old]]),duplicate:false}
const foreign:Insight = {store:'B',sku:'01',status:'hold',title:'Нет',amount:null,detail:'Чужой',action:'Нет'}
const cards = pilot234(g,[[foreign]])
if (cards.length!==3 || cards.some(c=>c.store!=='A' || c.sku!=='01' ||
    !c.detail.endsWith(' Источник: Акт 1; Акт 2') || !c.detail.includes('не доказывает')))
  throw Error('Ссылки и магазин')
const [ads,fee,delivery] = cards
if (ads.amount!==-33n || !ads.title.includes('перерасход') || !ads.action.includes('выше 1,67 ₽') ||
    !ads.action.includes('контрольной')) throw Error('Ставка и условие остановки')
if (fee.amount!==0n || !fee.detail.includes('объём +2,00 ₽, средняя цена +1,00 ₽'))
  throw Error('Та же доля комиссии при изменении объёма и цены')
if (delivery.amount!==52n || !delivery.title.includes('экономия') ||
    !delivery.detail.includes('объём +2,01 ₽') || !delivery.detail.includes('ставка −0,52 ₽'))
  throw Error('Расход вырос, но на единицу снизился; округление только в конце')
for (const patch of [{qty:0},{refs:[]},{pack:2},{profit:null},{logistics:null,commission:null,ads:null}]) {
  if (pilot234({...g,current:[{...now,...patch}]},[])[0].status!=='hold') throw Error('Нет базы сравнения')
}
if (pilot234({...g,current:[now,now]},[])[0].status!=='hold' ||
    pilot234(g,[[{...foreign,store:'A'}]])[0].status!=='hold') throw Error('Конфликт данных')
