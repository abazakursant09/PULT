import { signals81 } from './signals81'
import type { Row81 } from './native81'

const a:Row81 = {sku:'001',period:'2026-01-01/2026-01-07',barcode:null,pack:null,name:null,
  qty:2,sales:2000,net:-100,ads:300,logistics:null,refunds:200,stock:0,
  refs:['Файл 1, лист 1, строка 2'],missing:[]}
const b:Row81 = {...a,period:'2026-01-08/2026-01-14',qty:3,sales:2700,ads:0,stock:20,
  refs:['Файл 2, лист 1, строка 3']}
const old = {...a,period:'2025-12-25/2025-12-31',sales:1}
const input = [b,old,a]
const [price,ads,...extra] = signals81(input,'магазин')
if (extra.length || price.amount !== -100n || ads.amount !== -300n ||
    !price.title.includes('снизилась') || !ads.title.includes('снизились') || input[0] !== b)
  throw Error('Последние два периода, средняя цена и явный ноль рекламы')
for (const row of [price,ads]) {
  if (row.status !== 'fact' || row.store !== 'магазин' || row.sku !== '001' ||
      !row.detail.endsWith(' Источник: '+a.refs[0]+'; '+b.refs[0])) throw Error('Контекст и ссылки')
}
const [up,more] = signals81([a,{...b,sales:3300,ads:350}],'магазин')
if (up.amount !== 100n || more.amount !== 50n) throw Error('Рост цены и расходов')
if (signals81([a,{...b,sales:3000,ads:300,net:900}], 'магазин').length)
  throw Error('Остаток и начисления не доказывают действие')
const [missing,known] = signals81([a,{...b,qty:0}],'магазин')
if (missing.status !== 'hold' || missing.amount !== null || known.amount !== -300n)
  throw Error('Нет количества, реклама известна')
const [knownPrice,unknown] = signals81([a,{...b,ads:null}],'магазин')
if (knownPrice.amount !== -100n || unknown.status !== 'hold' || unknown.amount !== null)
  throw Error('Не подставлять ноль за неизвестные расходы')
for (const rows of [[a],[a,b,b],[a,{...b,sku:'002'}],[a,{...b,refs:[]}],
  [a,{...b,period:'2026-01-02/2026-01-08'}],[{...a,pack:1},{...b,pack:2}]]) {
  if (signals81(rows,'магазин').some(r=>r.status !== 'hold' || r.amount !== null))
    throw Error('Нет сопоставимой пары')
}
const [fraction] = signals81([{...a,qty:3,sales:301},{...b,sales:302}],'магазин')
if (fraction.amount !== null || !fraction.detail.includes('менее 1 коп.'))
  throw Error('Не вычитать округлённые средние')
