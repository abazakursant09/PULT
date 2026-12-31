import {priority359} from './priority359'
import type {Insight} from './types250'

const sections = Array.from({length:146},()=>({name:'',rows:[] as Insight[]}))
const period = '2024-02-12/2024-02-18'
const gap:Insight = {store:'М',sku:'001',status:'hold',amount:null,title:'Дополните выгрузку',
  detail:period+' · Не все операции подтверждены. Источник: Файл 1',action:'Проверьте XLSX.'}
sections[131].rows=[gap]
sections[145].rows=[{...gap,destination:137} as Insight]
sections[137].rows=[gap]
const pick = ()=>priority359(sections,'М')!
for (const [action,reason,task] of [
  ['Проверьте XLSX: сводку и детализацию за один период.','начислено','номер отчёта'],
  ['Платёж и «Передано в доставку» не доказывают выкуп.','выкуп','по заказу и SKU'],
  ['Сверьте «Сумма итого, руб.» и SKU в начислениях за этот период.','вклад','Сумма итого, руб.'],
  ['Сверьте «Количество» по SKU в строках продаж, не услуг.','себестоимость','Количество'],
]) {
  sections[135].rows=[{...gap,action}]
  const {row,index}=pick()
  if (index!==137 || row.status!=='hold' || row.sku!==gap.sku || row.detail!==gap.detail ||
      !row.title.includes(reason) || !row.action.includes(task) || row.action.includes(row.title))
    throw Error('Задача, причина и маршрут: '+task)
}
sections[135].rows=[{...gap,action:'Сводка WB',detail:'2023-01-01/2023-01-31'}]
if (pick().row.title.includes('WB')) throw Error('Не переносить причину другого периода')
const ready:Insight = {...gap,status:'fact',title:'Вклад',amount:100n}
sections[131].rows=[ready]
sections[145].rows=[]
sections[143].rows=[{...gap,action:'Укажите налог, постоянные и прочие расходы магазина за период.'}]
if (!pick().row.action.includes('введите 0') || pick().row.amount!==null) throw Error('Расходы владельца')
sections[143].rows=[ready]
sections[139].rows=[{...ready,amount:16342n,title:'После решения',action:'После решения'}]
if (!pick().row.title.includes('+163,42') || !pick().row.action.includes('Сверьте продажи'))
  throw Error('Динамика и конкретная проверка')
