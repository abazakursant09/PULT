import { guard78, limit78 } from './guard78'
import type { Item78, Pick78 } from './plan78'

const offer = {supplier:'А',cost:101,capacity:50,production:2,transit:3,acceptance:1,delay:0,refs:['Цена А']}
const item:Item78 = {sku:'001',asOf:'2026-05-01',sales:5,days:14,stock:4,incoming:2,safety:100,
  net:300,target:20,offers:[offer,{...offer,supplier:'Б',cost:150,refs:['Цена Б']}],refs:['Остатки']}
const pick:Pick78 = {sku:'001',supplier:'А',qty:4,cost:404,order:'2026-05-01',
  arrival:'2026-05-07',profit:796,refs:['План А']}
if (limit78(item) !== 5 || limit78({...item,safety:0}) !== 5 ||
    limit78({...item,sales:0}) !== 0 || limit78({...item,incoming:7}) !== 0)
  throw Error('Округлить спрос вверх, вычесть склад и поставки без страхового запаса')
if (limit78({...item,sales:Number.MAX_SAFE_INTEGER,days:Number.MAX_SAFE_INTEGER}) !== 24)
  throw Error('Точность промежуточного произведения')
const other = {...pick,supplier:'Б',qty:3,cost:450,profit:450,refs:['План Б']}
const rows = guard78([item],1000,[pick,other],'магазин')
const sku = rows.find(r => r.sku === item.sku)
if (!sku || sku.store !== 'магазин' || sku.status !== 'check' || sku.amount !== 300n ||
    !sku.detail.includes('Сверх лимита: 2') || !sku.detail.includes('не экономия') ||
    !sku.detail.includes(' Источник: Остатки;') || !sku.detail.includes('План Б'))
  throw Error('Лимит общий для поставщиков, сокращаем дорогую партию первой')
if (rows.find(r => !r.sku)?.amount !== 146n) throw Error('Остаток не включает возможное сокращение')
const inside = guard78([item],404,[pick],'магазин')
if (inside.some(r => r.amount !== 0n)) throw Error('Заказ в пределах спроса и бюджета')
const empty = guard78([item],700,[],'магазин')
if (empty.find(r => !r.sku)?.amount !== 700n) throw Error('Не расходовать бюджет без заказа')
const wrong = guard78([item],700,[{...pick,cost:101}],'магазин')
if (wrong[0].status !== 'hold' || wrong[0].amount !== null) throw Error('Цена штуки не равна сумме партии')
