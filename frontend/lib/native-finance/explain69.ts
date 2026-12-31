import type {Item68, Saved68} from './input68'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'
import {verify68} from './verify68'

const advice = new Map([
  ['продажи', 'сравните выкупы и среднюю цену после скидок'],
  ['себестоимость объёма', 'сверьте количество продаж и возвратов'],
  ['доставка', 'сравните число доставок и стоимость одной операции'],
  ['реклама', 'сверьте расходы по кампаниям и связанные выкупы'],
  ['остальные начисления', 'сверьте удержания и корректировки в детализации'],
])

function firstStep(text:string, gap:bigint) {
  const prefix = 'Вклад статей: '
  if (!text.startsWith(prefix) || !text.endsWith('.')) return null
  let sum = 0n, lowest = 0n, driver = ''
  const seen = new Set<string>()
  for (const part of text.slice(prefix.length,-1).split('; ')) {
    const match = /^(.+?) ([+−-])([\d\s]+),(\d{2})\s*₽$/.exec(part)
    if (!match || !advice.has(match[1]) || seen.has(match[1])) return null
    const [,name,sign,whole,cents] = match
    seen.add(name)
    const value = BigInt(whole.replace(/\s/g,'') + cents) * (sign === '+' ? 1n : -1n)
    sum += value
    if (value < lowest) { lowest = value; driver = name }
  }
  if (!driver || sum !== gap) return null
  return 'Сначала ' + advice.get(driver) + '. Статья «' + driver + '»: ' + rub(lowest) + '.'
}

export function explain69(rows:Item68[], saved:Saved68[], changes:Map<string,string>):Insight[] {
  const key = ({store,sku}:Item68|Saved68) => JSON.stringify([store,sku])
  const items = new Map<string,Item68[]>()
  for (const row of rows) {
    const id = key(row)
    if (!items.has(id)) items.set(id,[])
    items.get(id)!.push(row)
  }
  const plans = new Map<string,Saved68[]>()
  for (const plan of saved) {
    const id = JSON.stringify([plan.store,plan.sku,plan.period])
    if (!plans.has(id)) plans.set(id,[])
    plans.get(id)!.push(plan)
  }
  const result:Insight[] = []
  for (const group of plans.values()) {
    const plan = group[0], id = key(plan)
    const matches = items.get(id) ?? []
    const [verified] = verify68(matches,group)
    const gap = verified.amount
    if (verified.status !== 'fact' || gap === null || gap >= 0n) continue
    // changes не содержит периода: при нескольких окнах привязка неоднозначна.
    const text = matches.length === 1 && matches[0].previous === plan.gain ? changes.get(id) : undefined
    const action = text && firstStep(text,gap)
    result.push({...verified,status:'check',title:'Недобор вклада · ' + plan.sku,
      detail:verified.detail + (action ? ' ' + text : ' Разбивка недобора не подтверждена.'),
      action:action || 'Сверьте базу плана и начисления по SKU за оба периода.'})
  }
  return result
}
