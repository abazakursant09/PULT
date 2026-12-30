import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Quality76 } from './quality76'
import type { Insight } from './types250'

type Option = Quality76['options'][number]
const valid = (n:number) => Number.isSafeInteger(n) && n >= 0

function variants(row:Quality76, count:number) {
  const byName = new Map<string,Option>()
  for (const option of row.options) {
    const {name,cost,prevented} = option
    const prior = byName.get(name)
    if (!name.trim() || !valid(cost) || !valid(prevented) || prevented > count ||
        (prior && (prior.cost !== cost || prior.prevented !== prevented))) return null
    byName.set(name,{name,cost,prevented})
  }
  return [...byName.values()].sort((a,b) => a.name.localeCompare(b.name,'ru'))
}

export function choice76(rows:Quality76[], store:string):Insight[] {
  const latest = new Map<string,Quality76[]>()
  for (const row of rows) {
    const prior = latest.get(row.sku)
    if (!prior || row.period > prior[0].period) latest.set(row.sku,[row])
    else if (row.period === prior[0].period) prior.push(row)
  }
  return Array.from(latest, ([sku,group]):Insight => {
    const {period} = group[0]
    const refs = [...new Set(group.flatMap(r => r.refs))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (action:string):Insight => ({store,sku,status:'hold',amount:null,
      title:'Сравнение мер отложено',detail:period + '. Возвратов: ' + group.length + '.' + source,action})
    const options = variants(group[0],group.length)
    if (!options?.length) return hold('Уточните стоимость мер и число предотвращаемых возвратов в пределах периода.')
    const signature = JSON.stringify(options)
    let loss = 0n
    for (const row of group) {
      if (row.reverse === null || ![row.reverse,row.damage,row.markdown,row.reimbursed].every(valid))
        return hold('Сверьте обратную доставку, ущерб, уценку и возмещение расходов.')
      if (JSON.stringify(variants(row,group.length)) !== signature)
        return hold('Сверьте варианты, расходы и число предотвращаемых возвратов по товару за период.')
      loss += BigInt(row.reverse) + BigInt(row.damage) + BigInt(row.markdown) - BigInt(row.reimbursed)
    }
    const count = BigInt(group.length)
    // Общий знаменатель сохраняет точное сравнение даже при дробной средней потере.
    const ranked = options.map(o => ({...o,net:loss*BigInt(o.prevented)-BigInt(o.cost)*count}))
      .sort((a,b) => a.net === b.net ? a.cost-b.cost : a.net > b.net ? -1 : 1)
    const best = ranked[0]
    const positive = best.net > 0n
    const comparison = ranked.map(o => o.name + ': ' + o.prevented + ' шт., затраты ' +
      rub(BigInt(o.cost)) + ', эффект ' + rub(round(o.net,count),true)).join('; ')
    return {store,sku,status:positive ? 'model' : 'check',amount:positive ? round(best.net,count) : null,
      title:positive ? 'Вариант для проверки: ' + best.name : 'Нет положительной экономии',
      detail:period + '. Возвратов: ' + count + ', средняя чистая потеря: ' + rub(round(loss,count)) +
        '. Сценарии при повторе условий, без гарантии: ' + comparison + '.' + source,
      action:'Проверьте прогноз на малой партии. Перед остановкой продаж учтите потерянный вклад, если он не включён в затраты.'}
  })
}
