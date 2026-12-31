import { track144 } from './track144'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'
import type { Insight } from './types250'

const periods=['2026-07-01/2026-07-31','2026-08-01/2026-08-31']
function make(id:string):Group85 {
  const product=(sku:string,profit:number,period:string):Econ82=>({
    sku,profit,period,barcode:null,pack:1,name:sku,qty:1,sales:500,stock:2,net:profit+200,
    unit:200,cogs:200,extra:0,ads:0,logistics:0,refunds:0,commission:0,storage:0,other:0,
    reason:'',refs:['Лист '+id+' '+sku],missing:[],
  })
  return { shop:{id,market:'ozon',label:id,periods,count:1,revision:'1',lines:[],suggestions:{}},
    duplicate:false,current:[product('01',-150,periods[1]),product('02',350,periods[1])],
    before:new Map(['01','02'].map(s=>[s,product(s,200,periods[0])])) }
}
const a=make('А'), b=make('Б')
const option:Insight={store:'А',sku:'01',status:'model',title:'Цена',amount:10000n,
  detail:periods[1]+' · Оценка. Источник: строка 7',action:'Проверьте цену.'}
const check:Insight={...option,status:'check',title:'Потери',amount:null,action:'Сверьте акт.'}
const first=[[option,{...option,store:'Б'}],[],[{...option,sku:'02'}],[check,{...check}],[],[]]
const budget={cash:1000n,payments:0n,returns:0n,buffer:0n}
const result=track144([a,b],budget,{А:[0,0]},first)
const tasks=result.filter(r=>r.sku)
const totals=result.filter(r=>!r.sku)
if (tasks.length!==3 || tasks[0].action!==check.action || tasks[0].store!=='А' ||
    tasks[1].store!=='Б' || tasks[2].sku!=='02' || tasks.some(r=>r.amount!==null))
  throw Error('Одна задача на магазин и SKU, без сложения альтернатив.')
if (totals.length!==2 || totals.some(r=>r.status!=='fact'||r.amount!==-200n ||
    !['4,00','2,00','не доказанный',' Источник: ',...periods].every(s=>r.detail.includes(s))))
  throw Error('Только фактическое изменение вклада магазина.')
if (track144([a],null,{},first).some(r=>r.sku==='02' && r.status==='model'))
  throw Error('Нет закупки без бюджета и сроков.')
const cash:Insight={status:'check',title:'Риск кассового разрыва',amount:-100n,
  detail:periods[1]+' Источник: общий бюджет продавца',action:'Отложите оплату.'}
const risk=track144([a],{...budget,payments:1100n},{},[...first.slice(0,4),[cash,cash],[]])
if (risk[0].title!==cash.title || risk.filter(r=>r.title===cash.title).length!==1) throw Error('Общий риск один раз.')
const conflict=track144([a],null,{},[[option,{...option,amount:3n}]])
if (conflict[0].status!=='hold') throw Error('Разные суммы одного действия.')
const missing=make('А')
missing.before.delete('01')
for (const groups of [[a,a],[missing],[{...a,duplicate:true}]]) {
  const held=track144(groups,budget,{},first)
  if (held.length!==1 || held[0].status!=='hold'||held[0].amount!==null) throw Error('Неоднозначная база.')
}
