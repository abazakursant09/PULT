import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { owner199 } from './owner199'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const now:Econ82={sku:'01',period:periods[1],qty:2,net:2500,sales:3000,profit:500,unit:1000,cogs:2000,
  extra:0,commission:null,storage:null,other:null,reason:'',refs:['Лист 1'],missing:[],stock:null,
  barcode:null,pack:null,name:null,ads:null,logistics:null,refunds:0}
const g:Group85={shop:{id:'М',market:'ozon',label:'Тест',periods,revision:'1',count:2,lines:[],suggestions:{}},
  current:[now],before:new Map([['01',{...now,period:periods[0]}]]),duplicate:false}
const sections:Insight[][]=Array.from({length:42},()=>[])
const other:Insight={store:'Чужой',sku:'01',title:'Чужое',detail:'',status:'check',action:'Проверить',amount:null}
sections[41]=[other,{...other,store:'М',title:'Сверка цены'}]
sections[5]=[{...other,sku:undefined,status:'hold'}]
const [ok]=owner199(g,sections)
if (ok.status!=='fact'||ok.store!=='М'||ok.amount!==500n||!ok.detail.includes(' Источник: Лист 1')||
    !ok.action.includes('Сверка цены')||ok.action.includes('Чужое')) throw Error('Изоляция и готовность')
function held(input:Group85,word:string) {
  const cards=owner199(input,sections)
  if (cards.length!==1||cards[0].amount!==null||cards[0].status!=='hold'||!cards[0].action.includes(word))
    throw Error('Первый шаг: '+word)
}
held({...g,current:[]},'начисления')
held({...g,before:new Map()},'два периода')
held({...g,current:[now,now]},'версию')
held({...g,shop:{...g.shop,periods:[periods[0],periods[0]]}},'периода')
const missing={...now,qty:null,profit:null,unit:null,cogs:null}
held({...g,shop:{...g.shop,market:'yandex'},current:[missing]},'выкуп')
held({...g,shop:{...g.shop,market:'wildberries'},current:[missing]},'номенклатуры')
held({...g,current:[{...now,extra:null}]},'расходы')
held({...g,current:[{...now,profit:42}]},'Пересчитайте')
sections[5].push({...other,sku:undefined,store:'М',status:'fact',amount:900n})
held(g,'итогом')
