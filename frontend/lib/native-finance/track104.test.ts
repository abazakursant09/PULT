import { track104 } from './track104'
import type { Group85 } from './plan85'
import { formatDriverMoney as rub } from './money'

const past='2026-01-01/2026-01-07', period='2026-01-08/2026-01-14', sku='01'
const item = {sku,period,qty:4,logistics:900,profit:-30,reason:'',pack:1,barcode:null,refs:['Продажи']}
const route = {sku,period,order:'1',region:'Юг',warehouse:'Б',delivery:600,qty:2,ref:'Рейс 1'}
const other = {...route,order:'2',warehouse:'А',delivery:200,qty:1,ref:'Рейс 2'}
const ret = {sku,period,key:'a',lot:'7',supplier:'С',sold:4,reverse:100,damage:30,markdown:10,
  reimbursed:20,refund:9000,compensation:9000,refs:['Акт 1']}
const second = {...ret,key:'b',refs:['Акт 2']}
function sample(routes256=[route,other],quality76=[ret,second]):Group85 {
  return {shop:{id:'shop',market:'ozon',periods:[past,period],routes256,quality76},
    current:[item],before:new Map([[sku,{...item,period:past,qty:2,logistics:300,refs:['Ранее']}]]),
    duplicate:false} as unknown as Group85
}
const run = (...groups:Group85[]) => track104(groups,null,{})
const rows = run(sample())
const driver = rows.find(r=>r.title.includes('объём'))
if (driver?.amount !== 600n || !driver.detail.includes(rub(300n,true))) throw Error('Вклад объёма и ставки')
if (!rows.some(r=>r.status==='fact' && r.amount===240n)) throw Error('Полные расходы без возврата выручки')
if (rows[0].status!=='check' || !rows.some(r=>r.title.includes('партия 7') && r.amount===null) ||
    !rows.some(r=>r.title.includes('два периода'))) throw Error('Повторы без задвоения')
const lane = rows.find(r=>r.status==='model')
if (lane?.amount!==200n || !lane.title.includes('Б → А')) throw Error('Ставки складов за единицу')
if (rows.some(r=>r.store!=='shop' || r.sku!==sku || !r.detail.includes(period) ||
    !r.detail.includes(' Источник: '))) throw Error('Адресат и источники')
const blocked = run(sample([route,route,other],[ret,ret]))
if (blocked.some(r=>r.status==='model'||r.amount===240n) || blocked.filter(r=>r.status==='hold').length<2)
  throw Error('Повторы заказов и возвратов')
if (run(sample([route,{...other,region:'Север'}])).some(r=>r.status==='model')) throw Error('Разные регионы')
if (run(sample(),sample()).some(r=>r.status!=='hold')) throw Error('Повтор магазина')
if (run(sample([],[])).filter(r=>r.status==='hold').length<2) throw Error('Не подставлять нули')
