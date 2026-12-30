import { choice76 } from './choice76'
import type { Quality76 } from './quality76'
import { formatDriverMoney as rub } from './money'

const options = [
  {name:'Упаковка',cost:40,prevented:1},
  {name:'Карточка',cost:10,prevented:1},
  {name:'Поставщик',cost:70,prevented:2},
  {name:'Остановка',cost:500,prevented:2},
]
const a:Quality76 = {sku:'A',period:'2026-02',key:'1',reason:null,refund:50000,compensation:9000,
  reverse:100,damage:30,markdown:20,reimbursed:50,lot:'L',supplier:'S',sold:20,
  liable:false,review:null,refs:['Документ 1'],missing:[],options}
const b = {...a,key:'2',reverse:200,refs:['Документ 2'],options:[...options].reverse()}
const old = {...a,period:'2026-01',reverse:99999,key:'3',options:[],refs:['Старый']}
const other = {...old,sku:'B',key:'4',reverse:10,options:[options[1]]}
const result = choice76([old,a,b,other],'shop')
const winner = result.find(r => r.sku === 'A')
if (result.length !== 2 || winner?.store !== 'shop' || winner.status !== 'model' ||
    winner.amount !== 230n || !winner.title.includes('Поставщик')) throw Error('Чистая экономия за последний период')
for (const part of [...options.map(o=>o.name),rub(150n),' Источник: Документ 1; Документ 2','без гарантии'])
  if (!winner.detail.includes(part)) throw Error(part)
if (winner.detail.includes('Старый') || result.find(r=>r.sku==='B')?.amount !== null)
  throw Error('Раздельные периоды и SKU, нулевой эффект не выбираем')
for (const changed of [{...b,options:[]},{...b,reverse:null},{...b,options:[{...options[0],prevented:3}]}]) {
  const [r] = choice76([a,changed],'shop')
  if (r.status !== 'hold' || r.amount !== null) throw Error('Несогласованные данные')
}
const tiny = [{name:'Тест',cost:0,prevented:2}]
const [exact] = choice76([{...a,reverse:1,options:tiny},{...b,reverse:2,options:tiny}],'shop')
if (exact.amount !== 3n) throw Error('Не округлять среднюю потерю до расчёта')
if (choice76([], 'shop').length) throw Error('Нет возвратов')
