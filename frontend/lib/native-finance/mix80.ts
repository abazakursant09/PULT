import type { Action80, Run80 } from './business80'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

export function choose80(run:Run80):Action80[] {
  if (run.actions.length > 16) throw Error('Для точного выбора оставьте не более 16 действий.')
  const valid = (n:number) => Number.isSafeInteger(n) && n >= 0
  if (!valid(run.budget) || !valid(run.available) ||
      run.actions.some(a => !valid(a.cost) || !valid(a.units) || !Number.isSafeInteger(a.gain)))
    throw Error('Проверьте бюджет, запас, расходы и эффект действий.')

  const options = run.actions.filter(a => a.gain > 0)
  const used = new Set<string>()
  const current:Action80[] = []
  let best:Action80[] = []
  let maximum = 0n
  let balance = run.budget
  function visit(index:number, cash:number, stock:number, gain:bigint) {
    if (index === options.length) {
      if (gain > maximum || (gain === maximum && cash > balance)) {
        maximum = gain
        balance = cash
        best = current.slice()
      }
      return
    }
    const a = options[index]
    const key = a.source.trim()
    if (a.cost <= cash && a.units <= stock && !used.has(key)) {
      if (key) used.add(key)
      current.push(a)
      visit(index+1,cash-a.cost,stock-a.units,gain+BigInt(a.gain))
      current.pop()
      if (key) used.delete(key)
    }
    visit(index+1,cash,stock,gain)
  }
  visit(0,run.budget,run.available,0n)
  return best
}

function source(values:string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

export function mix80(run:Run80):Insight[] {
  const selected = choose80(run)
  const group = 'Разбор'
  let gain = 0n, cost = 0n, units = 0
  const lines = selected.map((a):Insight => {
    gain += BigInt(a.gain)
    cost += BigInt(a.cost)
    units += a.units
    return {group,store:a.store,sku:a.sku,title:a.kind + ' · ' + a.sku,
      status:'model',amount:BigInt(a.gain),
      detail:'Количество: ' + a.qty + (a.warehouse ? '. Склад: ' + a.warehouse : '') +
        '. Из общего запаса: ' + a.units + ' шт. Расходы: ' + rub(BigInt(a.cost)) +
        '. Эффект после расходов: ' + rub(BigInt(a.gain)) + '.' + source(a.refs),
      action:'Перед выполнением сверьте условия действия ' + a.id + ' и доступный остаток.'}
  })
  const summary:Insight = {group,title:'Единый план действий',status:lines.length ? 'model' : 'check',
    amount:lines.length ? gain : null,
    detail:'Выбрано действий: ' + lines.length + '. Расходы: ' + rub(cost) +
      '. Остаток бюджета: ' + rub(BigInt(run.budget)-cost) + '. Остаток общего запаса: ' +
      (run.available-units) + ' шт. ' + (lines.length ? 'Расчётный эффект после затрат: ' + rub(gain) + '.'
        : 'Нет доступного варианта с положительным эффектом.') + source(selected.flatMap(a => a.refs)),
    action:lines.length ? 'Сверьте план перед запуском. Эффект не гарантирован и уже включает расходы.'
      : 'Проверьте лимиты, расходы и ожидаемый эффект вариантов.'}
  return [summary,...lines]
}
