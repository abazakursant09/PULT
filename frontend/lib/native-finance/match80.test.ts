import {match80,matched80} from './match80'
import type {Line80,Run80} from './business80'

const a:Line80 = {market:'Озон',store:'А',sku:'001',barcode:'4006381333931',pack:2,
  months:[],refs:['Остатки А','Остатки А']}
const b:Line80 = {...a,market:'Яндекс Маркет',store:'Б',sku:'002',refs:['Отчёт Б']}
const c:Line80 = {...a,market:'Вайлдберриз',store:'В',sku:'003',refs:['Отчёт В']}
const groups = matched80([a,b,c])
if (groups.length !== 1 || groups[0].length !== 3 || groups[0][0] !== a || groups[0][1] !== b)
  throw Error('Одна группа из исходных карточек трёх площадок')
for (const barcode of ['4006381333932','0000000000000','400638133393','4006381333931 ','400638133393А']) {
  if (matched80([{...a,barcode},{...b,barcode}]).length) throw Error('Ошибочный EAN-13: '+barcode)
}
for (const lines of [[a],[a,{...b,pack:1}],[a,{...b,market:a.market}],
  [a,b,{...c,market:a.market}],[a,b,{...a,barcode:'5901234123457'}],[a,a,b],
  [{...a,pack:1.5},{...b,pack:1.5}],[a,{...b,sku:a.sku,barcode:'5901234123457'}]]) {
  if (matched80(lines).length) throw Error('Неоднозначность, другая упаковка или совпадение только SKU')
}
if (matched80([a,{...b,sku:a.sku}]).length !== 1) throw Error('SKU локален для магазина')
const run:Run80 = {lines:[a,b,{...c,pack:3}],budget:0,available:0,actions:[],facts:[],selected:[]}
const [summary,match,hold] = match80(run)
if (summary.store !== undefined || summary.amount !== null || match.status !== 'fact' ||
    !match.detail.endsWith(' Источник: Остатки А; Отчёт Б') ||
    hold.status !== 'hold' || hold.store !== c.store || hold.sku !== c.sku)
  throw Error('Общий итог, доказательства группы и несопоставленная карточка')
