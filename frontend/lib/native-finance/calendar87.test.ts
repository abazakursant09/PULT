import { calendar87 } from './calendar87'
import { formatDriverMoney as rub } from './money'

const base = {asOf:'2024-02-27',target:'2024-02-28/2024-02-29',arrivalDays:2,
  spend:700n,receipt:950n,cash:1000n,reserved:300n,payout:'2024-02-29',delay:1,confirmed:true}
function check(change:Partial<typeof base>) {
  const result = calendar87({...base,...change})
  if (typeof result === 'string') throw Error(result)
  return result
}
const full = check({})
if (full.free !== 700n || full.paid !== '2024-03-01' || full.closing !== 1250n)
  throw Error('Високосный год, поставка и выплата в последний день, резерв не списывается')
for (const change of [{confirmed:false},{payout:''},{payout:'',confirmed:false}]) {
  const r = check(change)
  if (r.paid !== null || r.closing !== 300n || r.free !== 700n)
    throw Error('Без явного подтверждения и даты поступления нет')
}
const gap = check({spend:701n})
if (gap.free !== 700n || !gap.note.includes('Дефицит') || !gap.note.includes(rub(1n)))
  throw Error('Поздняя выплата не финансирует закупку')
const low = check({cash:100n,spend:0n,confirmed:false})
if (low.free !== 0n || low.closing !== 100n || !low.note.includes(rub(200n)))
  throw Error('Исходный дефицит резерва')
if (check({arrivalDays:0,delay:0}).paid !== '2024-02-29' ||
    check({payout:'2024-12-31'}).paid !== '2025-01-01') throw Error('Границы дат')
for (const change of [{asOf:'2024-02-28'},{target:'2024-02-28/2024-02-30'},
  {target:'2024-02-28/2024-02-27'},{target:'2024-02-28/2024-02-29/'},
  {arrivalDays:3},{arrivalDays:-1},{delay:1.5},{delay:-1},{payout:'2024-02-28'},
  {payout:'2024-02-30'},{payout:'9999-12-31'},{reserved:-1n},{spend:-1n},{receipt:-1n},{cash:-1n}]) {
  if (typeof calendar87({...base,...change}) !== 'string') throw Error('Нарушены границы календаря')
}
