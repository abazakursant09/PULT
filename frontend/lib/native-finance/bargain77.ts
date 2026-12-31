import { formatDriverMoney as rub } from './money'
import type { Supply77 } from './suppliers77'
import type { Insight } from './types250'

export function bargain77(rows:Supply77[], store:string):Insight[] {
  const latest = new Map<string,string>()
  for (const r of rows)
    if (r.period > (latest.get(r.sku) ?? '')) latest.set(r.sku,r.period)

  const lots = new Map<string,Supply77[]>()
  for (const r of rows) {
    if (latest.get(r.sku) !== r.period) continue
    const key = JSON.stringify([r.sku,r.supplier,r.lot])
    const group = lots.get(key)
    if (group) group.push(r)
    else lots.set(key,[r])
  }
  const terms = (r:Supply77) => [r.units,r.short,r.defects,r.price,r.freight,r.credit,r.loss,r.net,r.target]
  return Array.from(lots.values(), (items):Insight => {
    const r = items[0]
    const scope = {store,sku:r.sku,group:'Разбор',title:'Переговоры: ' + r.supplier + ' · партия ' + r.lot}
    const refs = [...new Set(items.flatMap(x => x.refs).filter(s => s.trim()))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const values = terms(r)
    if (!values.every(Number.isSafeInteger) || values.slice(0,7).some(n => n < 0) ||
        r.target < 0 || r.units - r.short <= r.defects ||
        items.some(x => terms(x).some((n,i) => n !== values[i]))) {
      return {...scope,status:'hold',amount:null,detail:r.period + ' · Нет однозначного расчёта на годную единицу.' + source,
        action:'Сверьте накладную, количество годных, затраты и условия партии.'}
    }
    const units = BigInt(r.units)
    const good = units - BigInt(r.short) - BigInt(r.defects)
    const price = BigInt(r.price)
    // Предельная сумма за все единицы накладной, включая негодные.
    const allowed = (BigInt(r.net)-BigInt(r.target))*good - BigInt(r.freight) + BigInt(r.credit) - BigInt(r.loss)
    const gap = price*units - allowed
    const cap = allowed < 0n ? null : allowed / units
    const detail = r.period + ' · Годных: ' + good + ' из ' + units + '. Доход до закупки и потерь: ' +
      rub(BigInt(r.net)) + ', цель: ' + rub(BigInt(r.target)) + ' на годную штуку. Цена: ' + rub(price) +
      '. ' + (cap === null ? 'Даже нулевая цена не покрывает цель.' : 'Предельная закупочная цена: ' + rub(cap) + '.') +
      ' Полученная компенсация уже учтена.' + source
    if (gap <= 0n) return {...scope,status:'fact',amount:0n,detail,
      action:'При этих условиях цель достигнута. Дополнительная скидка не нужна.'}
    const action = cap === null
      ? 'Скидки недостаточно. При текущей цене обсудите дополнительную компенсацию за партию: ' + rub(gap) + '.'
      : 'Обсудите скидку от ' + rub(price-cap) + ' за каждую штуку по накладной или разовую компенсацию ' +
        rub(gap) + ' за партию. Не складывайте варианты.'
    return {...scope,status:'model',amount:gap,detail,action}
  })
}
