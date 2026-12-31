import { move80 } from './move80'
import { formatDriverMoney as rub } from './money'
import type { Action80, Run80 } from './business80'

const a:Action80 = {id:'a',kind:'Перемещение',store:'А',sku:'001',warehouse:'Север',qty:4,
  cost:400,gain:101,units:4,source:'Расчёт',refs:['Тариф А']}
const b = {...a,id:'b',store:'Б',warehouse:'Юг',gain:150,refs:['Тариф Б']}
const ad = {...a,id:'ad',kind:'Реклама',cost:600,gain:9999,units:0,refs:['Реклама']}
const line = {market:'Озон',store:'А',sku:'001',barcode:'111',pack:1,months:[],refs:['Остатки']}
const run:Run80 = {lines:[line,{...line,market:'Маркет',store:'Б'}],budget:1000,available:4,
  actions:[ad,b,a],facts:[],selected:[ad,{...a}]}
const [total,first,other,...extra] = move80(run)
if (extra.length || total.store !== undefined || total.amount !== 101n || total.status !== 'model' ||
    !total.detail.includes(rub(400n)) || total.detail.includes('Реклама')) throw Error('Только выбранные перемещения')
if (first.store !== 'А' || first.sku !== '001' || first.amount !== 101n ||
    !first.title.includes('Озон · Север') || !first.detail.endsWith(' Источник: Тариф А; Остатки'))
  throw Error('Площадка и склад по магазину и SKU, расходы уже вычтены')
if (other.store !== 'Б' || other.status !== 'check' || other.amount !== null ||
    !other.detail.includes(rub(49n,true)) || !other.title.includes('Маркет · Юг'))
  throw Error('Более выгодное предложение не подменяет план')
for (const blocked of [{...b,cost:401},{...b,units:5},{...b,gain:0}]) {
  const alternative = move80({...run,actions:[a,ad,blocked]})[2]
  if (alternative.status !== 'hold' || alternative.amount !== null) throw Error('Недоступный вариант')
}
for (const invalid of [{...run,budget:999},{...run,available:3},{...run,selected:[a,a]},
  {...run,selected:[{...a,gain:999}]},{...run,actions:[a,b,a]}]) {
  const [hold] = move80(invalid)
  if (hold.status !== 'hold' || hold.amount !== null) throw Error('Конфликт плана')
}
if (move80({...run,selected:[ad]}).some(r=>r.amount !== null)) throw Error('Нет выбранных перемещений')
if (move80({...run,actions:[ad],selected:[ad]}).length) throw Error('Не выводить рекламу')
const both = move80({...run,budget:1400,available:8,selected:[a,b,ad]})
if (both[0].amount !== 251n || run.actions[0] !== ad) throw Error('Итог без изменения входных данных')
