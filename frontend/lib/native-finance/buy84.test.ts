import { buy84, buyOption84 } from './buy84'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const old:Econ82 = {sku:'001',period:'2026-01-01/2026-01-07',barcode:'01',pack:1,name:null,
  qty:10,sales:3000,net:1505,ads:null,logistics:null,refunds:0,stock:2,refs:['Акт 1'],missing:[],
  unit:100,extra:0,cogs:1000,profit:505,commission:null,storage:null,other:null,reason:''}
const now:Econ82 = {...old,period:'2026-01-08/2026-01-14',qty:12,sales:3600,net:1920,
  stock:3,cogs:1200,profit:720,refs:['Акт 2']}
const option = buyOption84(now,old)
if (!option || option.capital !== 700n || option.effect !== 354n || option.stress !== 303n)
  throw Error('Только дополнительные единицы, округление один раз после умножения')
const [card,...rest] = buy84([old,now,{...old,sku:'002'}],'магазин')
if (rest.length || card.store !== 'магазин' || card.sku !== '001' || card.status !== 'model' ||
    card.amount !== null || !card.detail.endsWith(' Источник: Акт 1; Акт 2')) throw Error('Текущий SKU и ссылки')
for (const n of [700n,354n,303n]) if (!card.detail.includes(rub(n))) throw Error('Нет суммы сценария')
for (const change of [{stock:0},{stock:null},{stock:10},{stock:9},{profit:null},{profit:0},
  {unit:101},{unit:null},{barcode:'02'},{pack:2},{sales:0},{reason:'Сверьте данные'},{refs:[]}]) {
  const r = {...now,...change}
  if (buyOption84(r,old) !== null || buy84([r,old],'магазин')[0].status !== 'hold')
    throw Error('Необоснованная закупка: '+JSON.stringify(change))
}
if (buyOption84(now) || buyOption84(now,{...old,profit:-1}) || buyOption84(now,{...old,stock:0}) ||
    buyOption84(now,{...old,period:now.period}) || buyOption84(now,{...old,sku:'003'}))
  throw Error('Нужен сопоставимый прошлый период')
const duplicate = buy84([old,now,now],'магазин')
if (duplicate.length !== 1 || duplicate[0].status !== 'hold') throw Error('Дубли не дают сценарий')
