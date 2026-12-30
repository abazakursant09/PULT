import type { Group85 } from './plan85'
import { pilot249 } from './pilot249'
import { formatDriverMoney as rub } from './money'

const old='2026-07-01/2026-07-31', period='2026-08-01/2026-08-31'
const a={sku:'A',period,qty:2,commission:400,refs:['Август']}
const b={...a,sku:'B',qty:10,commission:1300}
const loss={case:'Д1',sku:'B',label:'Недостача',status:'open',reason:'Акт',loss:900,paid:650,
  outstanding:250,refs:['Акт 3','Платёж 4']}
const g={shop:{id:'М',market:'ozon',periods:[old,period],losses218:{items:[loss]}},
  current:[a,b],before:new Map([a,b].map(r=>[r.sku,{...r,period:old,qty:2,commission:200,refs:['Июль']}])),
  duplicate:false} as unknown as Group85
const foreign=pilot249({...g,duplicate:true},[]).map(c=>({...c,store:'Чужой'}))
const sections=Array.from({length:40},()=>foreign)
const cards=pilot249(g,sections)
if (cards[0].sku!=='B'||!cards[0].detail.includes(rub(300n))||!cards[0].detail.includes(rub(30n))||
    !cards[0].detail.endsWith(' Источник: Июль; Август')) throw Error('Приоритет по текущему объёму')
if (!cards.some(c=>c.detail.includes(rub(250n)))||cards.some(c=>c.amount!==null||c.store!=='М'))
  throw Error('Остаток не складывается с ростом')
const one={...g,current:[g.current[1]]}
if (pilot249({...one,current:[{...one.current[0],commission:1000}]},[])[0].status!=='fact')
  throw Error('Рост объёма не равен росту на штуку')
for (const patch of [{qty:0},{pack:2},{refs:[]},{commission:null}])
  if (pilot249({...one,current:[{...one.current[0],...patch}]},[])[0].status!=='hold')
    throw Error('Нет сопоставимых данных')
if (pilot249({...g,duplicate:true},[]).some(c=>c.status!=='hold')) throw Error('Повтор')
