import type {Econ82} from './economy82'
import type {Insight} from './types250'
import {formatDriverMoney as rub, roundDriverDivision} from './money'

export function compute82(row:Econ82):Econ82 {
  const {net,cogs,extra} = row
  const hold = (reason:string):Econ82 => ({...row,profit:null,reason})
  if (row.reason.trim()) return hold(row.reason)
  if (!row.sku.trim() || !row.period.trim() || !row.refs.some(ref=>ref.trim()))
    return hold('Сверьте SKU, период и ссылку на строку XLSX.')
  if (net === null || !Number.isSafeInteger(net))
    return hold('Подтвердите итог начислений по SKU в XLSX.')
  if (cogs === null || !Number.isSafeInteger(cogs) || cogs < 0)
    return hold('Уточните итоговую себестоимость проданного товара.')
  if (extra === null || !Number.isSafeInteger(extra) || extra < 0)
    return hold('Укажите дополнительные расходы продавца за период или явный ноль.')
  const profit = Number(BigInt(net)-BigInt(cogs)-BigInt(extra))
  if (!Number.isSafeInteger(profit)) return hold('Проверьте суммы: итог превышает точный диапазон копеек.')
  return {...row,profit}
}

function margin(amount:bigint, sales:number|null) {
  if (sales === null || !Number.isSafeInteger(sales) || sales <= 0)
    return 'Маржа не рассчитана: нужны положительные валовые продажи.'
  const bp = roundDriverDivision(amount*10000n,BigInt(sales))
  const value = bp < 0n ? -bp : bp
  return 'Маржа от продаж: '+(bp < 0n ? '−' : '')+value/100n+','+
    String(value%100n).padStart(2,'0')+'%.'
}

export function profit82(rows:Econ82[], store:string):Insight[] {
  const latest = new Map<string,Econ82>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    const prior = latest.get(row.sku)
    if (!prior || row.period > prior.period) {
      latest.set(row.sku,row)
      duplicates.delete(row.sku)
    } else if (row.period === prior.period) duplicates.add(row.sku)
  }
  return Array.from(latest, ([sku,item]):Insight => {
    const scope = {store,sku,group:'Разбор',title:'Вклад до налогов и постоянных расходов'}
    const refs = [...new Set(item.refs.map(ref=>ref.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const row = compute82(item)
    if (duplicates.has(sku) || row.profit === null)
      return {...scope,status:'hold',amount:null,detail:row.period+' · Вклад не подтверждён.'+source,
        action:duplicates.has(sku) ? 'Сверьте повторные строки SKU за один период.' : row.reason}
    const amount = BigInt(row.profit)
    return {...scope,status:'fact',amount,
      detail:row.period+' · Начисления XLSX '+rub(BigInt(row.net!))+' − себестоимость '+
        rub(BigInt(row.cogs!))+' − доп. расходы продавца '+rub(BigInt(row.extra!))+
        ' = '+rub(amount)+'. '+margin(amount,row.sales)+source,
      action:amount < 0n ? 'До новой закупки проверьте цену, себестоимость и удержания площадки.' :
        amount === 0n ? 'Пересмотрите цену: запаса на налоги и постоянные расходы нет.' :
        'Сопоставьте вклад с налогами и постоянными расходами магазина.'}
  })
}
