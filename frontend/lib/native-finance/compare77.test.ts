import { compare77 } from './compare77'
import { formatDriverMoney as rub } from './money'
import type { Supply77 } from './suppliers77'

const a:Supply77 = {
  sku:'001',period:'2026-02',lot:'1',supplier:'А',price:100,units:10,short:1,defects:1,
  freight:100,credit:40,delay:3,returns:1,loss:60,budget:5000,need:10,net:300,target:50,
  capacity:20,refs:['Акт А:2'],
}
const b:Supply77 = {...a,supplier:'Б',price:120,short:0,defects:0,freight:0,credit:0,
  returns:0,loss:0,refs:['Акт Б:3']}
const old = {...a,period:'2026-01',price:1,refs:['Старый акт']}
const result = compare77([a,old,b,{...old,sku:'002'}],'магазин')
const first = result[0]
if (result.length !== 2 || first.sku !== '001' || first.store !== 'магазин' ||
    first.status !== 'model' || first.amount !== 200n || first.detail.includes('Старый акт') ||
    result[1].status !== 'hold') throw Error('Последний период по каждому SKU')
for (const part of ['По накладной: А','По факту за годную единицу: Б',rub(140n),rub(120n),
  rub(20n),rub(200n),' Источник: Акт А:2; Акт Б:3']) {
  if (!first.detail.includes(part)) throw Error('Нет сравнения: '+part)
}

const third = {...b,supplier:'В',units:3,freight:1}
const [fraction] = compare77([third,b],'shop')
if (fraction.amount !== 3n || !fraction.detail.includes('менее 1 коп.'))
  throw Error('Округление только после умножения на потребность')
const weighted = compare77([b,{...b,lot:'2',price:230,units:1},{...b,supplier:'В',price:140}],'shop')
if (weighted[0].amount !== 100n) throw Error('11 единиц по средней цене 130 копеек')
const [tie] = compare77([b,{...b,supplier:'В'}],'shop')
if (tie.amount !== 0n || !tie.detail.includes('цены равны')) throw Error('Нет разницы')
for (const items of [[a,b,b],[a,{...b,capacity:9}],[a,{...b,need:9}],
  [{...a,budget:1199},{...b,budget:1199}],[a,{...b,short:10}],[a,{...b,price:1.5}]]) {
  const [row] = compare77(items,'shop')
  if (row.status !== 'hold' || row.amount !== null) throw Error('Не подтверждён расчёт на весь объём')
}
if (compare77([],'shop').length) throw Error('Пустая выборка')
