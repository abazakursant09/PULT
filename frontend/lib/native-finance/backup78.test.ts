import { backup78 } from './backup78'
import { timing78 } from './date78'
import { formatDriverMoney as rub } from './money'
import type { Item78, Offer78, Pick78 } from './plan78'

const offer = (supplier:string,cost:number,capacity:number,delay=0):Offer78 =>
  ({supplier,cost,capacity,production:1,transit:1,acceptance:1,delay,refs:[supplier]})
const main = offer('Основной',100,10)
const spare = offer('Резервный',120,5)
const item:Item78 = {sku:'A',asOf:'2026-05-01',sales:30,days:30,stock:12,incoming:0,safety:2,
  net:150,target:30,refs:['Остатки'],offers:[main,spare,offer('Поздний',50,20,60),offer('Дорогой',121,20)]}
function pick(i:Item78,o:Offer78,qty:number):Pick78 {
  const {order,arrival} = timing78(i,o)
  return {sku:i.sku,supplier:o.supplier,qty,cost:o.cost*qty,profit:(i.net-o.cost)*qty,order,arrival,refs:o.refs}
}
const picks = [pick(item,main,10),pick(item,spare,2)]
const [a,b] = backup78([item],2000,picks,'S')
if (a.store !== 'S' || a.sku !== 'A' || a.status !== 'model' || a.amount !== null ||
    !a.detail.includes('Резервный: заменить до 3 из 10') || !a.detail.includes(rub(60n,true)) ||
    !a.detail.includes(' Источник: Остатки; Основной; Резервный') || b.status !== 'hold')
  throw Error('Только свободная мощность, в срок и в пределах цели')
const other = {...item,sku:'B',offers:[main]}
const all = [...picks,pick(other,main,2)]
const [limited] = backup78([item,other],1479,all,'S')
if (!limited.detail.includes('до 1 из 10') || !limited.detail.includes(timing78(item,spare).arrival))
  throw Error('Общий бюджет после замены, без округления вверх')
if (backup78([item,other],1440,all,'S')[0].status !== 'hold') throw Error('Нет денег на доплату')
const cheap = {...item,offers:[main,offer('Другой',90,30)]}
const [full] = backup78([cheap],1000,[picks[0]],'S')
if (!full.detail.includes('до 10 из 10') || !full.detail.includes(rub(-100n,true)) ||
    picks[0].qty !== 10 || backup78([item],2000,[],'S').length) throw Error('Резерв не увеличивает заказ')
