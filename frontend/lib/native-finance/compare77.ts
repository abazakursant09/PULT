import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Supply77 } from './suppliers77'
import type { Insight } from './types250'

type Offer = { name:string; invoice:bigint; units:bigint; cost:bigint; good:bigint; capacity:number }
type Rate = (offer:Offer) => [bigint,bigint]
const invoice:Rate = o => [o.invoice,o.units]
const actual:Rate = o => [o.cost,o.good]

function gap(rate:Rate, a:Offer, b:Offer, count = 1n) {
  const [x,n] = rate(a), [y,m] = rate(b)
  return round((x*m-y*n)*count,n*m)
}

function rank(offers:Offer[], rate:Rate) {
  return [...offers].sort((a,b) => {
    const [x,n] = rate(a), [y,m] = rate(b)
    return x*m === y*n ? a.name.localeCompare(b.name,'ru') : x*m < y*n ? -1 : 1
  })
}

function comparison(label:string, rate:Rate, first:Offer, other:Offer) {
  const [x,n] = rate(first), [y,m] = rate(other)
  const diff = gap(rate,other,first)
  const text = x*m === y*n ? 'цены равны' : 'разница ' + (diff ? rub(diff) : 'менее 1 коп.')
  return label + ': ' + first.name + ' — ' + rub(round(x,n)) + ', ' + other.name + ' — ' +
    rub(round(y,m)) + '; ' + text + ' за шт.'
}

function compare(items:Supply77[], store:string):Insight {
  const {sku,period,need,budget} = items[0]
  const scope = {store,sku,group:'Разбор',title:'Сравнение поставщиков'}
  const refs = [...new Set(items.flatMap(r => r.refs).filter(s => s.trim()))]
  const source = refs.length ? ' Источник: '+refs.join('; ') : ''
  const hold = (detail:string,action:string):Insight => ({
    ...scope,status:'hold',amount:null,detail:period+' · '+detail+source,action,
  })
  const suppliers = new Map<string,Offer>()
  const lots = new Set<string>()
  for (const r of items) {
    const key = JSON.stringify([r.supplier,r.lot])
    const prior = suppliers.get(r.supplier)
    if (!store.trim() || !sku.trim() || !period.trim() || !r.supplier.trim() || !r.lot.trim() ||
        !r.refs.some(s => s.trim()) || lots.has(key) || r.need !== need || r.budget !== budget ||
        (prior && prior.capacity !== r.capacity) ||
        ![r.price,r.units,r.short,r.defects,r.freight,r.credit,r.loss,r.capacity,need,budget]
          .every(n => Number.isSafeInteger(n) && n >= 0) ||
        !r.units || r.short > r.units-r.defects)
      return hold('Данные партий не согласованы.', 'Сверьте накладные, приёмку, лимиты и потребность SKU.')
    lots.add(key)
    const offer = prior ?? {name:r.supplier,invoice:0n,units:0n,cost:0n,good:0n,capacity:r.capacity}
    const value = BigInt(r.price)*BigInt(r.units)
    offer.units += BigInt(r.units)
    offer.invoice += value
    offer.good += BigInt(r.units-r.short-r.defects)
    offer.cost += value+BigInt(r.freight)-BigInt(r.credit)+BigInt(r.loss)
    suppliers.set(r.supplier,offer)
  }
  const offers = [...suppliers.values()]
  if (offers.length < 2 || offers.some(o => !o.good))
    return hold('Нужны хотя бы два поставщика с годными единицами.',
      'Проверьте недостачу и брак по актам приёмки за тот же период.')

  const [cheap,next] = rank(offers,invoice)
  const [best,second] = rank(offers,actual)
  // При смене лидера сравниваем с самым дешёвым по накладной, иначе — со вторым по факту.
  const base = best === cheap ? second : cheap
  const effect = gap(actual,base,best,BigInt(need))
  const detail = comparison('По накладной',invoice,cheap,next)+' '+
    comparison('По факту за годную единицу',actual,best,base)+' '+
    'При прежних условиях на '+need+' шт. разница между '+base.name+' и '+best.name+': '+rub(effect)+
    '. Просрочка не оценена в рублях. Это не прогноз прибыли.'
  if (need > best.capacity && best.capacity>0 && base.capacity>=best.capacity &&
      best.cost*BigInt(best.capacity)<=BigInt(budget)*best.good)
    return hold(comparison('По накладной',invoice,cheap,next)+' '+
      comparison('По факту за годную единицу',actual,best,base)+' '+
      'На доступные '+best.capacity+' шт. разница затрат при прежних условиях: '+rub(gap(actual,base,best,BigInt(best.capacity)))+
      '. На все '+need+' шт. расчёт не подтверждён.', 'Запросите условия на остальные '+(need-best.capacity)+' шт.')
  if (need > best.capacity || best.cost*BigInt(need) > BigInt(budget)*best.good)
    return hold(detail, need > best.capacity ? 'Лимит поставщика ниже потребности. Запросите объём на остаток.' :
      'Расчётная стоимость выше бюджета. Пересчитайте объём и условия оплаты.')
  return {...scope,status:effect > 0n ? 'model' : 'fact',amount:effect,detail:period+' · '+detail+source,
    action:'До заказа подтвердите цену, объём годных, сроки и расходы на доставку. Проверьте бюджет по счёту.'}
}

export function compare77(rows:Supply77[], store:string):Insight[] {
  const latest = new Map<string,Supply77[]>()
  for (const row of rows) {
    const items = latest.get(row.sku)
    if (!items || items[0].period < row.period) latest.set(row.sku,[row])
    else if (items[0].period === row.period) items.push(row)
  }
  return [...latest.values()].map(items => compare(items,store))
}
