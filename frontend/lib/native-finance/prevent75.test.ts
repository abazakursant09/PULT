import { prevent75 } from './prevent75'
import type { Return75 } from './returns75'
import { formatDriverMoney as rub } from './money'

const row:Return75 = {sku:'A',period:'2026-05',key:'R1',reason:'Повреждение',
  refund:50000,reverse:321,compensation:900,refs:['Документ 1:7'],missing:[]}
const result = prevent75([row,{...row}],'shop')
const first = result[0]
if (result.length !== 1 || first.store !== 'shop' || first.sku !== 'A' ||
    first.status !== 'model' || first.amount !== 321n) throw Error('Только доставка, один раз')
for (const text of [' Источник: Документ 1:7','Повреждение',rub(321n),rub(320n),'не гарантированная'])
  if (!first.detail.includes(text)) throw Error(text)
for (const text of ['упаковку','Цену','ассортимента','закупки'])
  if (!first.action.includes(text)) throw Error(text)
const pair = prevent75([row,{...row,key:'R2',reverse:1,reason:null,refund:null,compensation:null}],'B')
if (pair.length !== 2 || pair[1].amount !== 1n || !pair[1].detail.includes(rub(0n)) ||
    !pair[1].detail.includes('не указана')) throw Error('Разные случаи одного SKU')
for (const reverse of [null,0,-1,0.5,2**53]) {
  const [hold] = prevent75([{...row,reverse}],'shop')
  if (hold.status !== 'hold' || hold.amount !== null) throw Error('Нет подтверждённого тарифа')
}
const conflict = prevent75([row,{...row,sku:'B'},row],'shop')
if (conflict.length !== 1 || conflict[0].amount !== null || conflict[0].sku)
  throw Error('Конфликт ключа не даёт оценку')
