import { owner204 } from './owner204'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

function sample(periods=['2023-12-01/2023-12-31','2024-01-01/2024-01-31']):Group85 {
  const r:Econ82={sku:'01',period:periods[1],qty:1,net:200,unit:100,cogs:100,extra:0,profit:100,
    sales:250,commission:null,storage:null,other:null,reason:'',refs:['Файл 1, лист 1, строка 4'],
    barcode:null,pack:null,name:null,ads:null,logistics:null,refunds:0,stock:null,missing:[]}
  return {shop:{id:'М',market:'ozon',label:'Тест',count:1,revision:'1',periods,lines:[],suggestions:{}},
    current:[r],before:new Map([['01',{...r,period:periods[0]}]]),duplicate:false}
}
const sections:Insight[][]=Array.from({length:42},()=>[])
const forecast:Insight={store:'М',sku:'01',title:'Прогноз',detail:'2024-02-01/2024-02-29 · план',
  action:'Сверить',status:'model',amount:1234n}
sections[26]=[{...forecast,store:'Б',amount:99999n},forecast]
const cards=owner204(sample(),sections)
if (!cards[0].title.includes('2024-03-01') || !cards[0].detail.includes('2024-02-01/2024-02-29') ||
    !cards[0].action.includes('SKU') || cards[1].status!=='model' || !cards[1].detail.includes('12,34') ||
    cards.some(c=>c.store!=='М'||c.amount!==null||!c.detail.includes(' Источник: '))) throw Error('Февраль и прогноз')
const week=sample(['2026-12-18/2026-12-24','2026-12-25/2026-12-31'])
week.shop.market='wildberries'
const next=owner204(week,sections)
if (!next[0].detail.includes('2027-01-01/2027-01-07') || !next[0].action.includes('номенклатуры') ||
    next.some(c=>c.status==='model')) throw Error('Неделя, переход года и чужой прогноз')
const partial=sample()
partial.shop.partial={period:partial.shop.periods[1],rows:[]}
for (const g of [partial,{...sample(),duplicate:true},sample(['2026-01-01/2026-01-07','2026-01-09/2026-01-15']),
  sample(['2026-02-01/2026-02-30','2026-03-01/2026-03-31']),sample(['2026-01-01/2026-01-07'])]) {
  const result=owner204(g,sections)
  if (result.length!==1 || result[0].status!=='hold') throw Error('Нельзя назначать сверку')
}
sections[26].push({...forecast,amount:1n})
if (owner204(sample(),sections).some(c=>c.status==='model')) throw Error('Конфликт цели')
