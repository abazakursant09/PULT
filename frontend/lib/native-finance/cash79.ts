import type { Decision79, Plan79 } from './business79'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

function calendar(plan:Plan79, rows:Decision79[], unrestricted = false) {
  const changes = new Map<string,bigint>()
  function add(day:string, amount:bigint) {
    changes.set(day,(changes.get(day) ?? 0n) + amount)
  }
  for (const flow of plan.flows) add(flow.day,BigInt(flow.amount))
  for (const row of rows) {
    const units = unrestricted ? Math.max(0,row.forecast-row.stock-row.shared) : row.buy
    if (units) add(row.pay,-BigInt(units)*BigInt(row.cost))
  }
  const reserve = BigInt(plan.reserve)
  let balance = BigInt(plan.opening)
  let minimum = balance, when = 'на старте'
  let first = balance < reserve ? when : ''
  const closing = new Map<string,bigint>()
  for (const day of [...changes.keys()].sort()) {
    balance += changes.get(day)!
    closing.set(day,balance)
    if (!first && balance < reserve) first = day
    if (balance < minimum) {
      minimum = balance
      when = day
    }
  }
  return { minimum, when, first, closing }
}

export function safe79(plan:Plan79, rows:Decision79[]):boolean {
  return calendar(plan,rows).minimum >= BigInt(plan.reserve)
}

function source(values:string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

export function cash79(plan:Plan79, rows:Decision79[]):Insight[] {
  if (!plan.lanes.length) return []
  const reserve = BigInt(plan.reserve)
  const actual = calendar(plan,rows)
  const full = calendar(plan,rows,true)
  const describe = (c:ReturnType<typeof calendar>) =>
    'минимум '+rub(c.minimum)+' ('+c.when+'). '+(c.first
      ? 'Первый разрыв: '+c.first+', максимальная нехватка до резерва: '+rub(reserve-c.minimum)+'.'
      : 'Запас над резервом: '+rub(c.minimum-reserve)+'.')
  const group = 'Разбор'
  const result:Insight[] = [{
    group,store:plan.lanes[0].store,title:'Календарь денег · все магазины',
    status:actual.first ? 'check' : 'model',amount:actual.minimum,
    detail:'На старте: '+rub(BigInt(plan.opening))+', резерв: '+rub(reserve)+'. По плану: '+describe(actual)+
      ' Без ограничений на закупку всей потребности после остатков и общего запаса: '+describe(full)+
      source(rows.flatMap(r => r.refs)),
    action:actual.first ? 'До оплаты восстановите резерв. Сверьте поступления и перенесите необязательные платежи.' :
      'Перед оплатой подтвердите даты поступлений. Прогноз продаж не включён в поступления.',
  }]
  const payments = rows.filter(r => r.buy > 0).sort((a,b) => a.pay.localeCompare(b.pay))
  for (const row of payments) {
    const balance = actual.closing.get(row.pay)!
    const amount = BigInt(row.buy)*BigInt(row.cost)
    result.push({group,store:row.store,sku:row.sku,title:row.pay+' · '+row.market+' · оплата закупки',
      status:actual.first ? 'check' : 'model',amount,
      detail:row.buy+' шт. × '+rub(BigInt(row.cost))+' = '+rub(amount)+
        '. Общий остаток после всех платежей дня: '+rub(balance)+'.'+source(row.refs),
      action:actual.first ? 'Согласуйте новую дату оплаты и перепроверьте резерв на всём горизонте.' :
        'Сверьте сумму и дату со счётом поставщика.'})
  }
  return result
}
