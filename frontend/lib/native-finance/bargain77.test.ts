import { bargain77 } from './bargain77'
import { formatDriverMoney as rub } from './money'
import type { Supply77 } from './suppliers77'

const lot:Supply77 = {sku:'SKU',period:'2026-05',supplier:'А',lot:'01',units:5,short:1,defects:1,
  price:100,freight:30,credit:20,loss:11,net:200,target:50,delay:0,returns:1,
  budget:10000,need:3,capacity:3,refs:['Акт']}
const result = bargain77([{...lot,period:'2026-04',price:1},lot,{...lot,refs:['Накладная']},
  {...lot,supplier:'Б',price:85},{...lot,lot:'02',net:50}],'S')
const [a,b,c] = result
// Доступно 429 коп. на 5 шт.: скидка 15 коп. за штуку либо 71 коп. за партию.
if (result.length !== 3 || a.store !== 'S' || a.sku !== 'SKU' || a.status !== 'model' ||
    a.amount !== 71n || !a.detail.includes(rub(85n)) || !a.action.includes(rub(15n)) ||
    !a.action.includes(rub(71n)) || !a.detail.includes(' Источник: Акт; Накладная'))
  throw Error('Порог цены и компенсация без промежуточного округления')
if (b.amount !== 0n || b.status !== 'fact') throw Error('Другой поставщик уже достигает цели')
if (c.amount !== 521n || !c.detail.includes('нулевая цена')) throw Error('Скидки недостаточно')
for (const rows of [[{...lot,short:4}], [lot,{...lot,credit:0}], [{...lot,price:1.5}]]) {
  const [hold] = bargain77(rows,'S')
  if (hold.status !== 'hold' || hold.amount !== null) throw Error('Нельзя подтвердить условия')
}
const price = Number.MAX_SAFE_INTEGER
if (bargain77([{...lot,price}],'S')[0].amount !== BigInt(price)*5n-429n)
  throw Error('Точность большой партии')
