import {owner154,route154} from './owner154'
import type {Group85} from './plan85'
import type {Insight} from './types250'
import type {Econ82} from './economy82'

const period='2026-02-01/2026-02-28'
const item:Econ82={sku:'А',period,sales:1000,qty:1,net:900,cogs:500,profit:400,unit:500,extra:0,
  reason:'',barcode:null,pack:null,name:null,ads:null,stock:null,refunds:null,other:null,storage:null,
  logistics:null,commission:null,refs:['Акт'],missing:[]}
const g:Group85={shop:{id:'М',label:'Тест',market:'ozon',revision:'1',count:2,
  periods:['2026-01-01/2026-01-31',period],lines:[],suggestions:{}},
  current:[item],before:new Map(),duplicate:false}
const sections:Insight[][]=[]
const row:Insight={store:'М',amount:400n,status:'fact',title:'Вклад',detail:'Итог. Источник: Акт',action:'Сверьте.'}
function check(index:number,amount:bigint|null) {
  const cards=owner154(g,sections)
  if (cards.length!==1 || cards[0].amount!==amount || cards[0].store!=='М' ||
      route154(g,sections)!==index || !cards[0].detail.includes(period)) throw Error('Переход '+index)
}
sections[42]=[row]
sections[41]=[{...row,store:'Другой',title:'После решения',status:'check'}]
check(42,400n)
sections[43]=[{...row,sku:'А',status:'model',amount:500n}]
check(43,500n)
sections[45]=[{...row,status:'check',amount:null}]
check(45,null)
sections[0]=[{...row,sku:'А',amount:-5198n}]
check(42,-5198n)
if (!owner154(g,sections)[0].detail.endsWith(' Источник: Акт')) throw Error('Ссылка')
sections[45]=[{...row,status:'hold'}]
check(45,null)
sections[46]=[{...row,status:'hold'}]
check(46,null)
sections[41].push({...row,status:'check',title:'После решения · проверка',amount:null})
check(41,null)
if (owner154({...g,duplicate:true},[])[0].status!=='hold') throw Error('Дубли')
