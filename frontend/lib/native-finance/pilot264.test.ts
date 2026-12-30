import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { pilot264 } from './pilot264'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const r:Econ82={sku:'42',period:periods[1],qty:2,net:400,sales:550,unit:100,cogs:200,extra:0,profit:200,
  barcode:null,pack:null,name:null,commission:null,storage:null,other:null,reason:'',stock:null,
  ads:null,logistics:null,refunds:0,missing:[],refs:['Лист 1']}
const g:Group85={shop:{id:'А',label:'Тест',market:'ozon',count:1,periods,lines:[],suggestions:{},revision:'1'},
  current:[r],before:new Map([[r.sku,{...r,period:periods[0]}]]),duplicate:false}
const sections:Insight[][]=Array.from({length:57},()=>[])
const option:Insight={store:'А',sku:'42',title:'Сверьте доставку',detail:periods[1]+' Источник: Лист 1',
  status:'model',amount:123n,action:'Сверьте тариф.'}
function one() {
  const rows=pilot264(g,sections)
  if (rows.length!==1 || rows[0].store!=='А' || !rows[0].action.includes('2026-10-01')) throw Error('Одна карточка с датой')
  return rows[0]
}
sections[50]=[{...option,store:'Б',status:'fact',amount:-999n}]
sections[53]=[option]
if (one().amount!==null || one().status!=='model' || !one().detail.includes('1,23')) throw Error('Оценка отдельно')
sections[55]=[{...option,status:'check'}]
if (one().status!=='check') throw Error('Сначала сверка')
sections[50].push({...option,status:'fact',amount:-101n,title:'После решения'})
const fact=one()
if (fact.amount!==-101n || fact.sku!=='42' || !fact.detail.includes('не доказана') ||
    !fact.detail.includes(' Источник: Лист 1')) throw Error('Проверенный результат магазина')
sections[54]=[{...option,sku:undefined,status:'hold',amount:null,title:'Уточните налог'}]
if (one().status!=='hold'||one().amount!==null) throw Error('Не подменять недостающие расходы прогнозом')
const [bad]=pilot264({...g,duplicate:true},sections)
if (bad.status!=='hold'||bad.amount!==null||bad.action.includes('2026-10-01')) throw Error('Дубль')
