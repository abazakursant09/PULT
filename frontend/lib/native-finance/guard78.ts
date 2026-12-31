import { formatDriverMoney as rub } from './money'
import type { Item78, Pick78 } from './plan78'
import type { Insight } from './types250'

const valid = (n:number) => Number.isSafeInteger(n) && n >= 0

export function limit78(item:Item78):number {
  const {sales,days,stock,incoming} = item
  if (![sales,days,stock,incoming].every(valid) || !days) throw Error('Проверьте спрос, дни и остатки.')
  const d = BigInt(days)
  const units = (BigInt(sales)*30n+d-1n)/d - BigInt(stock) - BigInt(incoming)
  if (units > BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Слишком большой объём закупки.')
  return units > 0n ? Number(units) : 0
}

function source(values:string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: '+refs.join('; ') : ''
}

export function guard78(items:Item78[],budget:number,picks:Pick78[],store:string):Insight[] {
  if (!items.length && !picks.length) return []
  const scope = {store,group:'Разбор'}
  const hold = (detail:string):Insight[] => [{...scope,title:'Проверьте план закупки',status:'hold',
    amount:null,detail,action:'Сверьте количество, цену за годную единицу и общий бюджет.'}]
  const catalog = new Map(items.map(item => [item.sku,item]))
  if (!valid(budget) || catalog.size !== items.length) return hold('Не подтверждён бюджет или повторяется SKU.')
  const orders = new Map<string, {qty:number; price:number; refs:string[]}[]>()
  let spent = 0n
  for (const pick of picks) {
    const offers = catalog.get(pick.sku)?.offers.filter(o => o.supplier === pick.supplier) ?? []
    const offer = offers[0]
    if (offers.length !== 1 || !valid(offer.cost) || !valid(pick.qty) || !pick.qty || !valid(pick.cost))
      return hold('Нет однозначной цены партии '+pick.sku+'.'+source(pick.refs))
    const cost = BigInt(offer.cost)*BigInt(pick.qty)
    if (BigInt(pick.cost) !== cost)
      return hold('Цена не совпадает с предложением по '+pick.sku+'.'+source([...pick.refs,...offer.refs]))
    spent += cost
    const lots = orders.get(pick.sku) ?? []
    lots.push({qty:pick.qty,price:offer.cost,refs:[...pick.refs,...offer.refs]})
    orders.set(pick.sku,lots)
  }
  const result:Insight[] = []
  for (const item of items) {
    const {sku,asOf,stock,incoming,sales,days} = item
    const limit = limit78(item)
    const lots = orders.get(sku) ?? []
    const qty = lots.reduce((sum,l) => sum+BigInt(l.qty),0n)
    const excess = qty > BigInt(limit) ? qty-BigInt(limit) : 0n
    let left = excess, amount = 0n
    // Сценарий: оставить более дешёвые единицы в пределах спроса.
    for (const lot of lots.sort((a,b) => b.price-a.price)) {
      const cut = left < BigInt(lot.qty) ? left : BigInt(lot.qty)
      amount += cut*BigInt(lot.price)
      left -= cut
    }
    const detail = asOf+' · Продано '+sales+' шт. за '+days+' дн. На складе: '+stock+', в пути: '+incoming+
      '. Лимит на 30 дней без страхового запаса: '+limit+' шт. В плане: '+qty+' шт. Сверх лимита: '+excess+
      ' шт. Это '+rub(amount)+' оборотных средств, не экономия.'
    result.push({...scope,sku,title:excess ? 'Закупка сверх спроса' : 'Лимит закупки на 30 дней',
      status:excess ? 'check' : 'model',amount,
      detail:detail+source([...item.refs,...lots.flatMap(l => l.refs)]),
      action:excess ? 'Проверьте возможность убрать '+excess+' шт. сначала из самых дорогих партий. Сверьте сроки поставки.' :
        'Не увеличивайте заказ ради освоения бюджета. Проверьте спрос перед оплатой.'})
  }
  const balance = BigInt(budget)-spent
  result.push({...scope,title:balance < 0n ? 'План превышает бюджет' : 'Остаток бюджета вне закупки',
    status:balance < 0n ? 'check' : 'model',amount:balance,
    detail:'Бюджет: '+rub(BigInt(budget))+'. В плане: '+rub(spent)+'. Остаток: '+rub(balance)+
      '. Это не экономия. Возможное сокращение партий не учтено.'+
      source([...items.flatMap(i => i.refs),...picks.flatMap(p => p.refs)]),
    action:balance < 0n ? 'До оплаты сократите план на '+rub(-balance)+'.' :
      'Оставьте остаток в резерве до подтверждения дополнительного спроса.'})
  return result
}
