import type {Input67} from './input67'
import type {Insight} from './types250'
import {formatDriverMoney} from './money'

export function rank67(rows:Input67[]):Insight[] {
  const groups = new Map<string, Map<string, Input67>>()
  for (const row of rows) {
    if (!row.store.trim() || !row.sku.trim() || !row.period.trim()) continue
    const key = JSON.stringify([row.store, row.period])
    const items = groups.get(key) ?? new Map<string, Input67>()
    const prior = items.get(row.sku)
    if (!prior) items.set(row.sku, row)
    else if (prior.net !== row.net || prior.previous !== row.previous)
      items.set(row.sku, {...row, net:null, missing:['расхождение по SKU']})
    groups.set(key, items)
  }

  const result:Insight[] = []
  for (const items of groups.values()) {
    const ordered = [...items.values()].sort((a,b) => {
      if (a.net === b.net) return a.sku.localeCompare(b.sku, 'ru')
      return a.net === null || (b.net !== null && a.net < b.net) ? 1 : -1
    })
    let rank = 0
    ordered.forEach(({store,sku,period,net,previous,missing}, i) => {
      const base = {store,sku,group:'Разбор'}
      if (net === null) {
        result.push({...base,status:'hold',amount:null,title:'Вне рейтинга · ' + sku,
          detail:period + ' · Вклад после себестоимости не подтверждён.',
          action:'Проверить: ' + (missing.join(', ') || 'расходы и себестоимость по SKU')})
        return
      }
      if (!i || ordered[i-1].net !== net) rank = i+1
      const declined = previous !== null && net < previous
      const check = net <= 0n || declined
      const change = previous === null ? '' : ' · Изменение: ' + formatDriverMoney(net-previous,true)
      result.push({...base,status:check ? 'check' : 'fact',amount:net,
        title:'№' + rank + ' по вкладу · ' + sku,
        detail:period + ' · Вклад после себестоимости: ' + formatDriverMoney(net) + change,
        action:net <= 0n ? 'Проверить цену и расходы до следующей закупки.' :
          declined ? 'Проверить, почему снизился вклад.' :
          rank === 1 ? 'Развивать: проверить спрос и запас перед закупкой.' :
          'Держать текущие условия и следить за вкладом.'})
    })
  }
  return result
}
