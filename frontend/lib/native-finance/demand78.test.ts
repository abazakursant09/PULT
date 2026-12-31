import {demand78, needs78} from './demand78'
import type {Item78} from './plan78'

const item:Item78 = {sku:'001',asOf:'2026-05-31',sales:10,days:6,stock:12,incoming:4,
  safety:3,net:900,target:100,offers:[],refs:['Продажи','Продажи','Склад']}
const rows = demand78([item],0,[],'shop')
if (rows.length !== 4) throw Error('Четыре горизонта')
for (const [i,days,sales,need] of [[0,7,12,0],[1,14,24,11],[2,30,50,37],[3,60,100,87]]) {
  const row = rows[i]
  if (needs78(item,days) !== need || row.store !== 'shop' || row.sku !== '001' ||
      row.status !== 'model' || row.amount !== null || !row.title.includes(days+' дней') ||
      !row.detail.includes('дней: '+sales+' шт.') || !row.detail.includes('закупке: '+need+' шт.') ||
      !row.detail.endsWith(' Источник: Продажи; Склад')) throw Error('Расчёт на '+days+' дней')
}
if (needs78({...item,sales:0,stock:0,incoming:1},30) !== 2) throw Error('Пополнение страхового запаса')
const max = Number.MAX_SAFE_INTEGER
if (needs78({...item,sales:max,days:60,stock:max,incoming:0},60) !== 3)
  throw Error('Без потери точности при умножении и вычитании')
if (demand78([{...item,days:0}],0,[],'shop')[0].status !== 'hold' ||
    demand78([],0,[],'shop').length) throw Error('Нет базы для прогноза')
