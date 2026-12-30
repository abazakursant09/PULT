import { cost76 } from './cost76'
import { formatDriverMoney as rub } from './money'
import type { Quality76 } from './quality76'

const a: Quality76 = {
  sku:'001', period:'2026-02', key:'a', reason:null, refund:99999, compensation:55555,
  reverse:101, damage:202, markdown:33, reimbursed:14, refs:['Акт 1:3'], missing:[],
  lot:'L', supplier:'П', sold:10, review:null, liable:false, options:[],
}
const b = {...a, key:'b', reverse:11, reimbursed:0, refs:['Акт 1:4']}
const c = {...a, key:'c', supplier:'Р', sold:5, refs:['Акт 2:1']}
const old = {...a, key:'old', period:'2026-01', refs:['Старый акт']}
const rows = cost76([a,old,b,c,{...old,key:'d',sku:'002'}],'shop')
const item = rows.find(r => r.sku === '001')
if (rows.length !== 2 || !item || item.store !== 'shop' || item.status !== 'fact' ||
    item.amount !== 890n || item.detail.includes('Старый акт') ||
    rows.find(r => r.sku === '002')?.amount !== 322n) throw Error('Последний период каждого SKU')
for (const part of ['2026-02','3 из 15',rub(213n),rub(606n),rub(99n),rub(918n),rub(28n),
  rub(890n),' Источник: Акт 1:3; Акт 1:4; Акт 2:1']) {
  if (!item.detail.includes(part)) throw Error('Нет разбивки: ' + part)
}
for (const reimbursed of [0,336,337]) {
  const [row] = cost76([{...a,refund:null,compensation:null,reimbursed}],'shop')
  if (row.amount !== 336n - BigInt(reimbursed)) throw Error('Знак и ноль после возмещения')
}
const large = Number.MAX_SAFE_INTEGER
if (cost76([{...a,reverse:large,damage:large,markdown:0,reimbursed:0}],'shop')[0].amount !==
    2n * BigInt(large)) throw Error('Точность итоговой суммы')
if (cost76([{...a,damage:0.5}],'shop')[0].amount !== null || cost76([],'shop').length)
  throw Error('Нельзя подставлять неподтверждённые суммы')
