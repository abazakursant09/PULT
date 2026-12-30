import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const day = 86_400_000

function parseDay(value:string):number|null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return null
  const time = Date.parse(value+'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10) === value ? time : null
}

function shift(time:number, days:number):string|null {
  const result = time+days*day
  if (result > Date.UTC(9999,11,31)) return null
  return new Date(result).toISOString().slice(0,10)
}

export function calendar87(p:{
  asOf:string; target:Econ82['period']; arrivalDays:number; spend:bigint; receipt:bigint
  cash:bigint; reserved:bigint; payout:string; delay:number; confirmed:boolean
}):{free:bigint; paid:string|null; closing:bigint; note:string}|string {
  const dates = p.target.split('/')
  const today = parseDay(p.asOf), start = parseDay(dates[0]), end = parseDay(dates[1])
  if (dates.length !== 2 || today === null || start === null || end === null || end < start)
    return 'Проверьте дату расчёта и границы периода.'
  if (today+day !== start) return 'Дата расчёта должна быть за день до начала периода.'
  if (![p.arrivalDays,p.delay].every(n => Number.isSafeInteger(n) && n >= 0))
    return 'Срок поставки и задержка выплаты должны быть целыми неотрицательными днями.'
  if (![p.spend,p.receipt,p.cash,p.reserved].every(n => typeof n === 'bigint' && n >= 0n))
    return 'Проверьте расходы, поступление, деньги и резерв: нужны неотрицательные суммы в копейках.'
  const arrival = shift(today,p.arrivalDays)
  if (!arrival || arrival > dates[1]) return 'Поставка не успевает до конца периода. Пересчитайте срок.'

  let paid:string|null = null
  if (p.payout) {
    const payout = parseDay(p.payout)
    if (payout === null || payout < end) return 'Укажите выплату не раньше последнего дня периода.'
    if (p.confirmed === true) {
      paid = shift(payout,p.delay)
      if (!paid) return 'Дата выплаты с задержкой выходит за допустимые границы.'
    }
  }

  // Резерв ограничивает закупку, но не списывается со счёта.
  const free = p.cash > p.reserved ? p.cash-p.reserved : 0n
  const before = p.cash-p.spend
  const closing = before+(paid ? p.receipt : 0n)
  const note = 'Поставка: '+arrival+'. Свободно до закупки: '+rub(free)+', резерв: '+rub(p.reserved)+
    '. После оплаты: '+rub(before)+'. '+(before < p.reserved
      ? 'Дефицит до резерва: '+rub(p.reserved-before)+'. Отложите закупку до пополнения счёта.'
      : 'Резерв сохранён.')+' '+(paid
      ? 'Полная выплата '+rub(p.receipt)+' — '+paid+' (задержка: '+p.delay+' дн.). До поступления её не тратьте.'
      : 'Дата полной выплаты не подтверждена. Поступление не учтено.')+
    ' Расчётный остаток с резервом: '+rub(closing)+'.'
  return {free,paid,closing,note}
}
