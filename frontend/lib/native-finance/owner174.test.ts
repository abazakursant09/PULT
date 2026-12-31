import { owner174 } from './owner174'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

const old:Econ82 = {sku:'01',period:'2026-04-01/2026-04-30',barcode:'001',pack:1,name:null,
  qty:3,sales:3000,net:1600,cogs:1500,unit:500,extra:0,profit:100,ads:100,logistics:301,
  commission:300,refunds:0,storage:null,other:null,stock:3,refs:['Акт 1'],reason:'',missing:[]}
const now = {...old,period:'2026-05-01/2026-05-31',logistics:501,net:1400,profit:-100,refs:['Акт 2']}
const group:Group85 = {shop:{id:'A',label:'Тест',market:'ozon',count:2,revision:'1',
  periods:[old.period,now.period],lines:[],suggestions:{}},current:[now],
  before:new Map([[old.sku,old]]),duplicate:false}
const foreign:Insight = {store:'B',sku:'01',status:'hold',title:'Нет',detail:'Чужие данные',amount:null,action:'Стоп'}
const run = (patch:Partial<Econ82>) => owner174({...group,current:[{...now,...patch}]},[[foreign]])
const cards=run({})
if (cards.length!==2 || cards.some(c=>c.status!=='model' || c.store!=='A' || c.sku!=='01' ||
    c.amount!==null || !c.detail.endsWith(' Источник: Акт 1; Акт 2'))) throw Error('Область действия и ссылки')
for (const text of ['не выше 4,01 ₽','до 1,00 ₽/шт.','всего до 3,00 ₽','снижение 2,01 ₽'])
  if (!cards[0].detail.includes(text)) throw Error(text)
if (!cards[0].action.includes('тариф') || !cards[1].detail.includes('не ниже 1,01 ₽') ||
    !cards[1].action.includes('Стоп')) throw Error('Проверка и критерии')
const tight=run({net:1200,profit:-300})[0]
if (!tight.detail.includes('нужно ещё 1,00 ₽') || !tight.detail.includes('до 0,67 ₽/шт.'))
  throw Error('Прежнего тарифа недостаточно')
if (!run({net:999,profit:-501})[0].detail.includes('не выше 0,00 ₽')) throw Error('Нулевой предел')
if (!run({net:998,profit:-502})[0].detail.includes('не хватает 0,01 ₽')) throw Error('Недостижимость')
if (!run({ads:501})[0].action.includes('без рекламы') ||
    !run({commission:601})[0].action.includes('ставку')) throw Error('Проверка по выбранной статье')
for (const patch of [{profit:null},{net:1401},{refs:[]},{pack:2},{logistics:301}])
  if (run(patch)[0].status!=='hold') throw Error('Нет подтверждения')
if (owner174(group,[[{...foreign,store:'A'}]])[0].status!=='hold' ||
    owner174({...group,duplicate:true},[])[0].status!=='hold') throw Error('Конфликт или повтор')
