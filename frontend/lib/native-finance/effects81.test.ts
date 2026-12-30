import { effects81 } from './effects81'
import { formatDriverMoney as rub } from './money'
import type { Row81 } from './native81'

const a:Row81 = {sku:'A',period:'2026-03-01/2026-03-31',barcode:null,pack:null,name:null,
  qty:null,sales:10000,net:6000,ads:1000,logistics:500,refunds:200,stock:null,
  refs:['Файл 1, лист 1, строка 2'],missing:[]}
const b = {...a,period:'2026-04-01/2026-04-30',sales:11000,net:6700,ads:1300,
  logistics:400,refunds:250,refs:['Файл 2, лист 1, строка 5']}
const old = {...a,period:'2026-02-01/2026-02-28',net:0,refs:['Старый']}
const input = [b,old,a,{...a,sku:'B'}]
const [line,single] = effects81(input,'М1')
if (line.store !== 'М1' || line.sku !== 'A' || line.amount !== 700n || line.status !== 'fact' ||
    single.status !== 'hold' || single.amount !== null || input[1] !== old)
  throw Error('Два последних периода отдельно по SKU, без повторного вычитания расходов')
for (const text of ['Продажи: '+rub(1000n,true),'Реклама: '+rub(-300n,true),
  'Логистика: '+rub(100n,true),'Возвраты: '+rub(-50n,true),'Прочие изменения: '+rub(-50n,true),
  'не прибыль',' Источник: '+a.refs[0]+'; '+b.refs[0]])
  if (!line.detail.includes(text)) throw Error(text)
const [partial] = effects81([a,{...b,ads:null}],'М1')
if (partial.amount !== 700n || partial.status !== 'check' || !partial.action.includes('Реклама') ||
    partial.detail.includes('Прочие изменения') || !partial.detail.includes(rub(-350n,true)))
  throw Error('Неизвестный расход не равен нулю')
for (const row of [{...b,net:null},{...b,period:'2026-03-31/2026-04-30'}]) {
  const [hold] = effects81([a,row],'М1')
  if (hold.amount !== null || hold.status !== 'hold') throw Error('Нет сопоставимых итогов')
}
const large = Number.MAX_SAFE_INTEGER
if (effects81([{...a,net:large},{...b,net:-large}],'М1')[0].amount !== -2n*BigInt(large))
  throw Error('Точность отрицательного изменения')
