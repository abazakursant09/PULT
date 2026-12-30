import type {Decision79, Lane79, Plan79} from './business79'
import type {Insight} from './types250'
import {formatDriverMoney as rub} from './money'

function observed(window:Lane79['history'][number]) {
  return {units:window.sales-window.promo, days:window.days-window.out-window.promoDays}
}

export function predict79(lane:Lane79):number|null {
  if (lane.history.length !== 2) return null
  const [old,recent] = lane.history.map(observed)
  if (old.days <= 0 || recent.days <= 0 || old.units < 0 || recent.units < 0) return null
  const a = BigInt(old.days), b = BigInt(recent.days)
  // Среднее скоростей, а не суммарных продаж: окна могут быть разной длины.
  const numerator = (BigInt(old.units)*b + 2n*BigInt(recent.units)*a) * 30n * BigInt(lane.season)
  const denominator = 3n*a*b*100n
  const forecast = (numerator+denominator-1n)/denominator
  return forecast <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(forecast) : null
}

function source(values:string[]) {
  const refs = [...new Set(values.map(v=>v.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

export function forecast79(plan:Plan79, rows:Decision79[]):Insight[] {
  if (!plan.lanes.length) return []
  const group = 'Разбор'
  const lines:Insight[] = []
  let demand = 0n, shared = 0n, buy = 0n, spend = 0n
  for (const row of rows) {
    const {store,sku,market,forecast,stock,season} = row
    const amount = BigInt(row.buy)*BigInt(row.cost)
    demand += BigInt(forecast)
    shared += BigInt(row.shared)
    buy += BigInt(row.buy)
    spend += amount
    const windows = row.history.map(observed).map(w=>w.units+' шт. за '+w.days+' дн.').join(' → ')
    lines.push({store,sku,group,status:'model',amount,
      title:market+' · '+sku+' · спрос на 30 дней: '+forecast+' шт.',
      detail:'Без акций и дней без остатка: '+windows+'. Вес скоростей 1:2, сезонность '+season+
        '%. На складе: '+stock+' шт., из общего запаса: '+row.shared+' шт., купить: '+row.buy+
        ' шт. на '+rub(amount)+'.'+source(row.refs),
      action:stock+row.shared+row.buy < forecast ? 'Проверьте нехватку товара и сроки пополнения.' :
        'Перед заказом сверьте остатки и календарь акций.'})
  }
  const incomplete = !rows.length || rows.length !== plan.lanes.length
  const summary:Insight = {store:plan.lanes[0].store,group,title:'Спрос на 30 дней по магазинам',
    status:incomplete ? 'hold' : 'model',amount:incomplete ? null : spend,
    detail:(incomplete ? 'Прогноз доступен не для всех товаров.' :
      'Прогноз: '+demand+' шт. Из общего запаса: '+shared+' шт. Закупка: '+buy+' шт. на '+rub(spend)+'.')+
      source(plan.lanes.flatMap(l=>l.refs)),
    action:incomplete ? 'Проверьте два периода продаж в наличии без акций.' :
      'Сверьте закупку с бюджетом и сроками поставок.'}
  return [summary,...lines]
}
