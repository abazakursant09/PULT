import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { pilot259 } from './pilot259'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
const r:Econ82={sku:'01',period:periods[1],qty:2,sales:500,net:400,cogs:200,extra:0,unit:100,profit:200,
  commission:null,storage:null,other:null,reason:'',ads:null,refunds:0,logistics:null,name:null,
  stock:null,barcode:null,pack:null,missing:[],refs:['Лист 1']}
const g:Group85={shop:{id:'А',market:'ozon',periods,label:'А',lines:[],suggestions:{},revision:'1',count:1},
  current:[r],before:new Map([[r.sku,{...r,period:periods[0]}]]),duplicate:false}
const sections:Insight[][]=Array.from({length:53},()=>[])
function step(patch:Partial<Econ82>,market='ozon') {
  const rows=pilot259({...g,shop:{...g.shop,market},current:[{...r,...patch}]},sections)
  if (rows.length!==1 || rows[0].store!=='А' || !rows[0].detail.includes(' Источник: Лист 1')) throw Error('Один шаг с источником')
  return rows[0]
}
if (step({qty:null,unit:null},'yandex').destination!==137 || !step({qty:null},'yandex').action.includes('выкуп') ||
    !step({net:null}).action.includes('Сумма итого') || !step({qty:null},'wildberries').action.includes('Количество'))
  throw Error('Сначала данные выгрузки')
if (step({unit:null}).destination!==89 || !step({extra:null}).title.includes('Расходы вне XLSX') ||
    pilot259({...g,duplicate:true},sections)[0].status!=='hold') throw Error('Затраты и дубли')
const fact:Insight={store:'Б',sku:'01',status:'fact',amount:1n,title:'Итог',action:'Сверьте',detail:periods[1]+' Источник: Лист 1'}
sections[50]=[fact]
if (step({}).status!=='fact'||step({}).destination!==89) throw Error('Чужой результат')
sections[50].push({...fact,store:'А'})
if (step({}).destination!==139 || step({}).amount!==null) throw Error('Результат без повторной суммы')
