import type {Econ82} from './economy82'
import type {Insight} from './types250'
import {formatDriverMoney as rub, roundDriverDivision as round} from './money'

export function price83(rows:Econ82[], store:string):Insight[] {
  const latest = rows.reduce((p,r)=>r.period > p ? r.period : p,'')
  const current = new Map<string,Econ82>()
  const duplicates = new Set<string>()
  for (const row of rows) {
    if (row.period !== latest) continue
    if (current.has(row.sku)) duplicates.add(row.sku)
    current.set(row.sku,row)
  }
  return Array.from(current.values(), (r):Insight => {
    const scope = {store,sku:r.sku,group:'Разбор',title:'Цена +5% · спрос и вклад',amount:null}
    const refs = [...new Set(r.refs.map(s=>s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: '+refs.join('; ') : ''
    const hold = (why:string):Insight => ({...scope,status:'hold',
      detail:latest+' · '+why+source,action:'Сверьте продажи, количество, комиссию и вклад по SKU.'})
    if (duplicates.has(r.sku)) return hold('Повтор SKU за один период.')
    if (r.reason || !refs.length || !r.sku.trim() || !latest)
      return hold(r.reason || 'Нет ссылки на отчёт по товару за период.')
    const {qty,sales,commission,profit,cogs} = r
    if (qty === null || sales === null || commission === null || profit === null || cogs === null ||
        ![qty,sales,commission,profit,cogs].every(Number.isSafeInteger) ||
        qty <= 0 || commission < 0 || sales <= commission || cogs < 0)
      return hold('Нужны объём, вклад, себестоимость и комиссия ниже выручки.')

    const units = BigInt(qty), revenue = BigInt(sales), base = BigInt(profit)
    const retained = revenue - BigInt(commission)
    const fixed = retained - BigInt(cogs) - base
    // После повышения цены: вклад при q продажах = variable20*q/(20*units) − fixed.
    const variable20 = 21n*retained - 20n*BigInt(cogs)
    const minimum = variable20 > 0n ? (fixed < 0n ? 1n : fixed*20n*units/variable20 + 1n) : null
    const threshold = minimum !== null ? 'Для положительного вклада нужно не менее '+minimum+' шт.' :
      fixed >= 0n ? 'При такой цене положительный вклад недостижим.' :
      'Положительный вклад зависит от прочих начислений, а не от роста объёма.'
    const same = round(retained,20n)
    const down = round(10n*retained-variable20,200n)
    const scenario = (delta:bigint) => 'вклад '+rub(base+delta)+' (изменение '+rub(delta,true)+')'
    return {...scope,status:'model',
      detail:latest+' · Средняя цена '+rub(round(revenue,units))+' → '+rub(round(21n*revenue,20n*units))+
        '. При прежнем спросе ('+qty+' шт.): '+scenario(same)+'. При спаде спроса на 10%: '+scenario(down)+
        '. '+threshold+' Доля комиссии и себестоимость единицы прежние, прочие расходы за период не меняются.'+source,
      action:minimum === null || minimum > units ? 'Сначала пересмотрите затраты: повышения на 5% недостаточно при прежнем объёме.' :
        'Проверьте цену на ограниченном объёме. Верните прежнюю, если вклад снизится.'}
  })
}
