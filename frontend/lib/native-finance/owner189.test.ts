import { owner189 } from './owner189'
import { profit82 } from './profit82'
import type { Econ82 } from './economy82'
import type { Group85 } from './plan85'
import type { Insight } from './types250'

const r:Econ82={sku:'А',period:'2026-08-01/2026-08-31',qty:2,unit:100,cogs:200,extra:10,
  net:300,profit:90,sales:400,commission:50,logistics:50,ads:0,storage:0,other:0,refunds:0,
  refs:['Файл 1','Файл 1'],missing:[],reason:'',stock:null,barcode:null,name:null,pack:null}
const g:Group85={shop:{id:'М',label:'Тест',market:'ozon',count:2,revision:'1',
  periods:['2026-07-01/2026-07-31',r.period],lines:[],suggestions:{}},current:[r],before:new Map(),duplicate:false}
function run(rows:Econ82[],amount=90n) {
  const sections:Insight[][]=Array.from({length:6},()=>[])
  sections[0]=[...profit82(rows,'М'),...profit82(rows,'Другой')]
  sections[5]=['М','Другой'].map(store=>({store,status:'fact',title:'Итог',amount,detail:'',action:''}))
  return owner189({...g,current:rows},sections)[0]
}
const ok=run([r])
if(ok.status!=='fact'||ok.amount!==null||ok.store!=='М'||!ok.detail.endsWith(' Источник: Файл 1'))
  throw Error('Сверка без повторной суммы')
for(const patch of [{refs:[]},{profit:91},{unit:null},{extra:null},{net:null},{qty:3}])
  if(run([{...r,...patch}]).status!=='hold') throw Error('Нет подтверждения')
if(run([r],89n).status!=='hold'||run([r,r]).status!=='hold')throw Error('Итог и повтор')
if(run([{...r,commission:null}]).status!=='check'||run([{...r,sales:null}]).status!=='check')
  throw Error('Неполная детализация не отменяет вклад')
if(run([{...r,sales:401},{...r,sku:'Б',sales:399}],180n).status!=='check')
  throw Error('Встречные расхождения не скрываются')
