import type {Group85} from './plan85'
import type {Insight} from './types250'
import {compute82} from './profit82'
import {formatDriverMoney as rub, roundDriverDivision as round} from './money'

function days(period:string) {
  const [a,b,...extra] = (period || '').split('/')
  const valid = (s:string) => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0,10) === s
  return !extra.length && valid(a) && valid(b) && a<=b ? BigInt((Date.parse(b)-Date.parse(a))/86400000+1) : 0n
}

export function owner149(g:Group85, sections:Insight[][], _disk?:Pick<Storage,'getItem'>):Insight[] {
  const {shop,current,before} = g
  const store = shop.id, [prior,period] = shop.periods
  const scope = {store,group:'Разбор',title:'Вклад товаров · '+(shop.label||store)}
  const refs = new Set<string>()
  const collect = (list:string[]) => list.forEach(s=>{if(s.trim()) refs.add(s.trim())})
  current.forEach(r=>collect(r.refs))
  const source = () => refs.size ? ' Источник: '+[...refs].join('; ') : ''
  const ids = new Set(current.map(r=>r.sku))
  const raw = (shop.native81 ?? []).filter(r=>r.period===period)
  const facts = (sections[0] ?? []).filter(r=>r.store===store && r.sku)
  const cards = new Map(facts.map(r=>[r.sku,r]))
  const expected = new Set([...ids,...raw.map(r=>r.sku),...cards.keys()])
  const a = days(prior), b = days(period)
  if (!store.trim() || !b || !current.length || g.duplicate || ids.size!==current.length ||
      cards.size!==facts.length || new Set(raw.map(r=>r.sku)).size!==raw.length ||
      current.some(r=>!r.sku.trim() || r.period!==period)) {
    return [{...scope,status:'hold',amount:null,detail:(period || 'Период не указан')+
      ' · Охват SKU не подтверждён. Итог не рассчитан.'+source(),
      action:'Сверьте магазин, период и повторы SKU. Нужна одна строка на товар за период.'}]
  }

  const known = current.filter(r=>{
    const card = cards.get(r.sku)
    return r.profit!==null && compute82(r).profit===r.profit &&
      (!facts.length || (card?.status==='fact' && card.amount===BigInt(r.profit)))
  })
  const complete = known.length===expected.size
  const total = known.reduce((s,r)=>s+BigInt(r.profit!),0n)
  const losses = known.filter(r=>r.profit!<0)
  const loss = losses.reduce((s,r)=>s-BigInt(r.profit!),0n)
  const text = [period+' · Подтверждено SKU: '+known.length+' из '+expected.size]
  if (complete) text.push('Вклад до налогов и постоянных расходов: '+rub(total))
  else text.push('Общий вклад не подтверждён')
  if (known.length) text.push((complete ? 'Убыточных SKU' : 'Убыточных среди проверенных')+
    ': '+losses.length+' на '+rub(loss))

  let falling = false
  if (complete && a>0n && prior.slice(-10)<period.slice(0,10) && before.size===current.length &&
      current.every(r=>{
        const old = before.get(r.sku)
        return old && old.sku===r.sku && old.period===prior && old.pack===r.pack &&
          old.barcode===r.barcode && old.profit!==null && compute82(old).profit===old.profit
      })) {
    let past = 0n
    for (const r of before.values()) { past += BigInt(r.profit!); collect(r.refs) }
    const delta = total*a-past*b
    falling = delta<0n
    text.push('В день: '+rub(round(past,a))+' за '+prior+' → '+rub(round(total,b))+
      ' ('+rub(round(delta,a*b),true)+')')
  } else text.push('Нет сопоставимой динамики за день')
  const worst = losses.sort((x,y)=>x.profit!-y.profit!)[0]
  const missing = current.find(r=>r.reason)
  const action = !complete ? (missing ? missing.sku+': '+missing.reason : 'Сверьте начисления и себестоимость по пропущенным SKU.') :
    worst ? 'Начните с SKU '+worst.sku+': проверьте цену и удержания.' :
    falling ? 'Сверьте продажи и расходы на единицу с прошлым периодом.' :
    'Сверьте вклад с налогами и постоянными расходами.'
  return [{...scope,status:complete ? 'fact' : 'hold',amount:complete ? total : null,
    detail:text.join('. ')+'.'+source(),action}]
}
