import { rank82 } from './rank82'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const a:Econ82 = {sku:'001',period:'2026-02-01/2026-02-28',barcode:null,pack:null,name:null,
  qty:1,sales:1000,net:800,ads:null,logistics:null,refunds:null,stock:null,
  refs:['Файл 1, лист 1, строка 2'],missing:['Реклама'],unit:901,extra:0,cogs:901,
  profit:-101,commission:null,storage:null,other:null,reason:''}
const b = {...a,sku:'002',profit:-250,cogs:1050,unit:1050,refs:['Файл 1, лист 1, строка 3']}
const noSales = {...a,sku:'003',sales:0,qty:0,net:-900,cogs:0,profit:-900}
const positive = {...a,sku:'004',profit:700,cogs:100,unit:100}
const zero = {...a,sku:'005',profit:0,cogs:800,unit:800}
const missing = {...a,sku:'006',profit:null,cogs:null,unit:null,reason:'Не указана себестоимость'}
const previous = {...a,sku:'007',period:'2026-01-01/2026-01-31',profit:-9999,refs:['Старый отчёт']}
const input = [noSales,positive,missing,a,b,zero,previous]
const [total,first,second,third,hold,...rest] = rank82(input,'магазин')
if (total.amount !== -1251n || total.store !== 'магазин' || total.sku || rest.length ||
    total.detail.includes('Старый отчёт') || input[0] !== noSales) throw Error('Только минусы последнего периода')
for (const part of ['5 из 6 SKU','Исключено: 1','Убыточных: 3',rub(1251n)])
  if (!total.detail.includes(part)) throw Error('Покрытие: '+part)
if (first.sku !== b.sku || second.sku !== a.sku || third.sku !== noSales.sku ||
    first.status !== 'fact' || first.amount !== -250n || !first.detail.endsWith(' Источник: '+b.refs[0]))
  throw Error('Сначала убыточные с продажами, затем остальные')
if (hold.sku !== missing.sku || hold.amount !== null || hold.status !== 'hold' ||
    !hold.detail.includes(missing.reason)) throw Error('Причина исключения')
if (rank82([missing],'магазин')[0].amount !== null || rank82([positive,zero],'магазин')[0].amount !== 0n)
  throw Error('Неизвестные потери не равны нулю')
if (rank82([a,a,b],'магазин')[0].amount !== -250n) throw Error('Повтор не учитывается дважды')
const big = -Number.MAX_SAFE_INTEGER
if (rank82([{...a,profit:big},{...b,profit:big}],'магазин')[0].amount !== 2n*BigInt(big))
  throw Error('Точность суммы')
if (rank82([],'магазин').length) throw Error('Пустой магазин')
