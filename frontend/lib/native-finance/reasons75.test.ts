import { reasons75 } from './reasons75'
import type { Return75 } from './returns75'
import { formatDriverMoney as rub } from './money'

const a: Return75 = { sku:'001', key:'a', period:'2026-01', reason:'Не подошёл размер',
  refund:10000, reverse:305, compensation:50, refs:['Акт 1:7'], missing:[] }
const b = {...a, key:'b', period:'2026-02', refs:['Акт 2:8']}
const result = reasons75([a,b,{...a},{...a,key:'c',reason:'Дефект'},{...a,key:'d',sku:'002'}],'shop')
const first = result[0]
if (result.length !== 3 || first.store !== 'shop' || first.sku !== '001' ||
    first.status !== 'check' || first.amount !== 610n || result[1].status !== 'fact' ||
    result[2].amount !== 305n) throw Error('Повтор только для одного SKU и причины без дублей')
for (const text of ['Возвратов: 2','2026-01','2026-02',rub(20000n),rub(610n),rub(100n),
  ' Источник: Акт 1:7; Акт 2:8']) if (!first.detail.includes(text)) throw Error(text)
for (const change of [{reverse:null},{reverse:0.5},{reverse:2**53},{refs:[]}]) {
  const [r] = reasons75([a,{...b,...change}],'shop')
  if (r.amount !== null || r.status !== 'hold') throw Error('Нельзя подставлять ноль')
}
const [unknown] = reasons75([{...a,reason:null},{...b,reason:null}],'shop')
if (unknown.status !== 'check' || unknown.amount !== 610n || !unknown.detail.includes('Общая причина не подтверждена')) throw Error('Нет доказанной общей причины')
const [unpaid]=reasons75([{...a,compensation:null}],'shop')
if(unpaid.amount!==305n||!unpaid.detail.includes('нет полной суммы')) throw Error('Компенсация не заменяет доставку')
const [zero] = reasons75([{...a,refund:null,reverse:0,compensation:0}],'shop')
if (zero.amount !== 0n || !zero.detail.includes('нет полной суммы')) throw Error('Выручка отдельно')
const conflict = reasons75([a,{...a,sku:'002'}],'shop')
if (conflict.some(r=>r.amount !== null || r.status !== 'hold')) throw Error('Ключ уникален по магазину')
if (reasons75([],'shop').length) throw Error('Пустой список')
