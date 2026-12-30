import type {Item78, Pick78} from './plan78'
import type {Insight} from './types250'

function forecast(item:Item78, days:number) {
  const span = BigInt(item.days)
  const sales = (BigInt(item.sales) * BigInt(days) + span - 1n) / span
  const need = sales + BigInt(item.safety) - BigInt(item.stock) - BigInt(item.incoming)
  return {sales, need:need > 0n ? need : 0n}
}

export function needs78(item:Item78, days:number):number {
  const {need} = forecast(item, days)
  if (need > BigInt(Number.MAX_SAFE_INTEGER)) throw new RangeError('Потребность превышает точный диапазон количества.')
  return Number(need)
}

// Потребность до распределения бюджета: план закупки ещё не является поступлением.
export function demand78(items:Item78[], _budget:number, _picks:Pick78[], store:string):Insight[] {
  const result:Insight[] = []
  for (const item of items) {
    const {sku,asOf,sales,days,stock,incoming,safety} = item
    const refs = [...new Set(item.refs.map(ref=>ref.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const scope = {store,sku,group:'Разбор',amount:null}
    if (![sales,days,stock,incoming,safety].every(n=>Number.isSafeInteger(n) && n >= 0) || !days) {
      result.push({...scope,status:'hold',title:'Прогноз не рассчитан',
        detail:asOf + ' · Не подтверждены продажи или запасы.' + source,
        action:'Сверьте число дней наблюдения, продажи, остатки, поступления и страховой запас.'})
      continue
    }
    for (const horizon of [7,14,30,60]) {
      const plan = forecast(item,horizon)
      result.push({...scope,status:'model',title:'Прогноз на ' + horizon + ' дней · ' + sku,
        detail:asOf + ' · Продано ' + sales + ' шт. за ' + days + ' дн. При том же темпе продажи за ' +
          horizon + ' дней: ' + plan.sales + ' шт. Потребность в закупке: ' + plan.need +
          ' шт. Остаток: ' + stock + ', доступно из поступлений: ' + incoming +
          ', страховой запас: ' + safety + ' шт.' + source,
        action:plan.need > 0n ? 'Сверьте потребность со сроком поставки и бюджетом. Горизонты не складывайте.' :
          'Дополнительная закупка на этот срок при текущем темпе не нужна.'})
    }
  }
  return result
}
