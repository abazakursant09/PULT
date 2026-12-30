import type { Action80, Run80 } from './business80'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

const moving = 'Перемещение'
const valid = (n:number) => Number.isSafeInteger(n) && n >= 0
const key = (r:{store:string;sku:string}) => JSON.stringify([r.store,r.sku])

function source(values:string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

function same(a:Action80,b:Action80) {
  return a.kind === b.kind && key(a) === key(b) && a.warehouse === b.warehouse &&
    a.qty === b.qty && a.cost === b.cost && a.units === b.units && a.gain === b.gain
}

export function move80(run:Run80):Insight[] {
  const offers = run.actions.filter(a => a.kind === moving)
  const chosen = run.selected.filter(a => a.kind === moving)
  if (!offers.length && !chosen.length) return []
  const group = 'Разбор'
  const hold = (detail:string):Insight[] => [{group,title:'Перемещения требуют сверки',
    status:'hold',amount:null,detail,action:'Сверьте состав плана, расходы и расход общего запаса.'}]
  if (!valid(run.budget) || !valid(run.available)) return hold('Не подтверждены бюджет или запас.')
  const byId = new Map(offers.map(a => [a.id,a]))
  const lines = new Map(run.lines.map(l => [key(l),l]))
  const ambiguous = new Set<string>()
  for (const line of run.lines) if (lines.get(key(line)) !== line) ambiguous.add(key(line))
  const located = (a:Action80) => !ambiguous.has(key(a)) && !!lines.get(key(a))?.market.trim() && !!a.warehouse.trim()
  if (byId.size !== offers.length || offers.some(a => !a.id.trim() || !valid(a.cost) ||
      !valid(a.units) || !valid(a.qty) || !a.qty || !Number.isSafeInteger(a.gain)))
    return hold('Проверьте повторы и суммы предложений.')

  const selected = new Set<string>()
  let cash = BigInt(run.budget), stock = BigInt(run.available)
  let cost = 0n, units = 0n, gain = 0n
  for (const a of run.selected) {
    const offer = byId.get(a.id)
    if (selected.has(a.id) || !valid(a.cost) || !valid(a.units) ||
        (a.kind === moving ? !offer || !same(a,offer) : !!offer))
      return hold('Выбранный план расходится с предложениями.'+source(a.refs))
    selected.add(a.id)
    cash -= BigInt(a.cost)
    stock -= BigInt(a.units)
    if (a.kind !== moving) continue
    cost += BigInt(a.cost)
    units += BigInt(a.units)
    gain += BigInt(a.gain)
  }
  if (cash < 0n || stock < 0n)
    return hold('Весь план превышает '+[cash < 0n ? 'бюджет' : '',stock < 0n ? 'общий запас' : '']
      .filter(Boolean).join(' и ')+'.'+source(chosen.flatMap(a => a.refs)))

  if (chosen.some(a => !located(a)))
    return hold('В плане не определены площадка или склад.'+source(chosen.flatMap(a => a.refs)))
  const result:Insight[] = [{
    group,title:'Перемещения в общем плане',status:!chosen.length ? 'hold' : chosen.some(a => a.gain <= 0) ? 'check' : 'model',
    amount:chosen.length ? gain : null,
    detail:(chosen.length ? 'Выбрано: '+chosen.length+'. Расходы: '+rub(cost)+', из общего запаса: '+units+
      ' шт. Дополнительная прибыль после расходов: '+rub(gain)+'.' : 'Перемещения не выбраны.')+
      ' После всех действий остаётся '+rub(cash)+' и '+stock+' шт.'+source(chosen.flatMap(a => a.refs)),
    action:'Не прибавляйте перемещения к общему плану повторно. Для смены склада пересчитайте план.',
  }]
  // Альтернативы сравниваем по одной вместо блока перемещений, остальные действия сохраняем.
  offers.sort((a,b) => Number(selected.has(b.id))-Number(selected.has(a.id)) ||
    b.gain-a.gain || a.cost-b.cost || a.id.localeCompare(b.id,'ru'))
  for (const a of offers) {
    const line = ambiguous.has(key(a)) ? undefined : lines.get(key(a))
    const picked = selected.has(a.id)
    const reasons:string[] = []
    if (!located(a)) reasons.push('уточните площадку и склад')
    if (BigInt(a.cost) > cash+cost) reasons.push('не хватает бюджета')
    if (BigInt(a.units) > stock+units) reasons.push('не хватает общего запаса')
    if (a.gain <= 0) reasons.push('нет положительной дополнительной прибыли')
    const label = picked ? 'В плане' : 'Вне плана'
    result.push({group,store:a.store,sku:a.sku,
      title:label+' · '+(line?.market || a.store)+' · '+(a.warehouse || 'склад не указан'),
      status:reasons.length ? 'hold' : picked ? 'model' : 'check',
      amount:picked && !reasons.length ? BigInt(a.gain) : null,
      detail:'Перемещение: '+a.qty+' шт., из общего запаса: '+a.units+' шт. Все расходы с логистикой: '+
        rub(BigInt(a.cost))+'. Чистый дополнительный эффект: '+rub(BigInt(a.gain))+'. '+
        (picked ? 'Уже учтено в плане.' : 'Вместо всех выбранных перемещений: '+
          (reasons.length ? reasons.join('; ') : 'изменение прибыли '+rub(BigInt(a.gain)-gain,true))+'.')+
        source([...a.refs,...(line?.refs ?? [])]),
      action:reasons.length ? 'Не отправляйте товар: '+reasons.join('; ')+'.' :
        picked ? 'Сверьте тариф и приёмку на выбранном складе.' :
          'Только для сравнения. Не добавляйте к плану без пересчёта.'})
  }
  return result
}
