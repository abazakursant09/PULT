import type { Decision79, Plan79 } from './business79'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

function source(values:string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

export function slow79(plan:Plan79, rows:Decision79[]):Insight[] {
  if (!plan.lanes.length) return []
  const group = 'Разбор'
  // Общий запас и будущая закупка ещё не лежат на складе этой площадки.
  const excess = rows.filter(r => r.stock > r.forecast).sort((a,b) => b.idle-a.idle)
  let tied = 0n, cash = 0n, covered = 0
  const lines = excess.map((r):Insight => {
    const qty = BigInt(r.stock-r.forecast)
    const cost = qty*BigInt(r.cost)
    tied += cost
    const options = [...r.exits].sort((a,b) => b.value-a.value || a.name.localeCompare(b.name,'ru'))
    const best = options[0]
    const amount = best && best.value > 0 ? qty*BigInt(best.value) : null
    if (amount !== null) {
      cash += amount
      covered++
    }
    const comparison = options.map(o => o.name + ': ' + rub(BigInt(o.value)*qty)).join('; ')
    const detail = r.market + ' · Без продаж: ' + r.idle + ' дн. Остаток: ' + r.stock +
      ', прогноз: ' + r.forecast + ', избыток: ' + qty + ' шт. По закупке: ' + rub(cost) + '. ' +
      (comparison ? 'Возврат денег после затрат за весь избыток: ' + comparison + '.' : 'Нет оценок выхода.') +
      (amount === null ? '' : ' Разница с закупкой: ' + rub(amount-cost,true) + '. Это не прибыль.') + source(r.refs)
    return {group,store:r.store,sku:r.sku,amount,status:amount === null ? 'check' : 'model',
      title:amount === null ? 'Проверьте избыток товара' : 'Сценарий возврата денег: «' + best.name + '»',
      detail,
      action:amount === null ? 'Уточните, сколько вернётся после всех расходов. Не списывайте товар по прогнозу.'
        : 'Сверьте спрос и условия для всего избытка. До подтверждения не перемещайте товар и не увеличивайте бюджет.'}
  })
  const summary:Insight = {group,store:plan.lanes[0].store,title:'Избыток запасов по магазинам',
    status:covered ? 'model' : excess.length ? 'check' : 'fact',amount:covered ? cash : null,
    detail:'Позиций сверх прогноза: ' + excess.length + '. По закупке: ' + rub(tied) + '. ' +
      (covered ? 'Возможный возврат денег по ' + covered + ' позициям: ' + rub(cash) + '. Это не прибыль и не доступный бюджет.'
        : 'Положительный возврат денег не рассчитан.') + source(excess.flatMap(r => r.refs)),
    action:excess.length ? 'Начните с самого долгого простоя. В итоге учтён один вариант на позицию, без перемещения запасов.'
      : 'Проверьте остатки после обновления прогноза.'}
  return [summary,...lines]
}
