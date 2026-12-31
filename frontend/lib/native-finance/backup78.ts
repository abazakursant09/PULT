import { timing78 } from './date78'
import { formatDriverMoney as rub } from './money'
import type { Item78, Pick78 } from './plan78'
import type { Insight } from './types250'

export function backup78(items:Item78[], budget:number, picks:Pick78[], store:string):Insight[] {
  const key = (sku:string, supplier:string) => JSON.stringify([sku,supplier])
  const selected = new Map<string,number>()
  for (const p of picks) {
    const id = key(p.sku,p.supplier)
    selected.set(id,(selected.get(id) ?? 0) + p.qty)
  }
  const plans = items.flatMap(item => item.offers.map(offer => ({
    item,offer,qty:selected.get(key(item.sku,offer.supplier)) ?? 0,
  }))).filter(p => p.qty > 0)
  const free = BigInt(budget) - plans.reduce((sum,p) => sum + BigInt(p.offer.cost)*BigInt(p.qty),0n)

  return plans.map(({item,offer,qty}):Insight => {
    const {sku} = item
    const scope = {store,sku,group:'Разбор',title:'Резерв на замену · ' + offer.supplier}
    const options = item.offers.flatMap(alt => {
      const spare = alt.capacity - (selected.get(key(sku,alt.supplier)) ?? 0)
      const profit = BigInt(item.net) - BigInt(alt.cost)
      if (alt.supplier === offer.supplier || spare <= 0 || profit < BigInt(item.target)) return []
      const time = timing78(item,alt)
      if (time.late > 0) return []
      // Замена освобождает стоимость только отменённых единиц исходного заказа.
      const delta = BigInt(alt.cost) - BigInt(offer.cost)
      let units = BigInt(Math.min(qty,spare))
      if (delta > 0n && free < delta*units) units = free/delta
      if (units <= 0n || delta*units > free) return []
      return [{alt,time,units,profit,change:delta*units}]
    })
    options.sort((a,b) => a.units !== b.units ? (a.units > b.units ? -1 : 1)
      : a.alt.cost-b.alt.cost || a.time.arrival.localeCompare(b.time.arrival) ||
        a.alt.supplier.localeCompare(b.alt.supplier,'ru'))
    const best = options[0]
    const refs = [...new Set([...item.refs,...offer.refs,...(best?.alt.refs ?? [])].map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    if (!best) return {...scope,status:'hold',amount:null,
      detail:'Для ' + qty + ' шт. нет доступной замены в срок с целевой прибылью и в общем бюджете.' + source,
      action:'Уточните свободную мощность, дату приёмки и цену годной единицы у другого поставщика.'}
    const {alt,time,units,profit,change} = best
    return {...scope,status:'model',amount:null,
      detail:alt.supplier + ': заменить до ' + units + ' из ' + qty + ' шт. по ' + rub(BigInt(alt.cost)) +
        ' за годную единицу. Прибыль на штуку: ' + rub(profit) + '. Изменение затрат: ' + rub(change,true) +
        '. Заказ: ' + time.order + ', приёмка: ' + time.arrival + '.' + source,
      action:'При задержке, росте цены или снижении доли годных сначала подтвердите отмену заменяемого объёма. ' +
        'Это отдельный сценарий: не добавляйте резерв к заказу и не складывайте варианты.'}
  })
}
