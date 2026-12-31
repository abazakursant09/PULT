import { track139, gap139 } from './track139'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const periods = ['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const row:Econ82 = {sku:'01',period:periods[1],pack:1,barcode:'001',name:null,qty:10,stock:1,
  unit:100,cogs:1000,net:1250,extra:0,profit:250,sales:2000,logistics:50,ads:null,storage:null,
  other:null,refunds:null,commission:null,reason:'',missing:[],refs:['Август']}
const a:Group85 = {shop:{id:'A',periods,market:'ozon'} as Group85['shop'],current:[row],
  before:new Map([['01',{...row,period:periods[0],refs:['Июль']}]]),duplicate:false}
const b:Group85 = {...a,shop:{...a.shop,id:'B',market:'wildberries'}}
const budget = {cash:1100n,payments:100n,returns:100n,buffer:100n}
const terms = {A:[0,0],B:[0,0]} as Record<string,[number,number]>
const cards = track139([a,b],budget,terms,[],1000n)
const horizons = cards.filter(c=>c.title.startsWith('Вклад новых'))
if (horizons.length!==3 || !horizons.every(c=>c.detail.includes('Стресс:') && c.detail.includes(' Источник: ')))
  throw Error('Три горизонта с источниками')
const buys = cards.filter(c=>c.sku)
if (buys.length!==1 || !buys[0].store || !buys[0].detail.includes(rub(800n)) ||
    !cards.some(c=>c.detail.includes('Ozon:') && c.detail.includes('WB:'))) throw Error('Общий бюджет')
// 8 шт. по 25 коп. за цикл, выплаты в дни 31, 59 и 87.
const single = track139([a],budget,terms,[],1000n)
if (single[0].amount!==400n || !single.some(c=>c.detail.includes(rub(400n,true))))
  throw Error('Цель от вклада, а не от денег; разница с остановкой после первого заказа')
if (gap139(null,1n)!==null || gap139(50n,55n)!==0n || gap139(50n,-5n)!==55n ||
    track139([a],budget,terms,[])[0].amount!==null) throw Error('Явная цель')
for (const groups of [[a,a],[{...a,current:[row,row]}],[{...a,before:new Map()}],
  [{...a,current:[{...row,logistics:null}]}]]) {
  if (track139(groups,budget,terms,[],100n).some(c=>c.status!=='hold')) throw Error('Неполные данные')
}
