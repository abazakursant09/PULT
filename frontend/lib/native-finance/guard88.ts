import { formatDriverMoney as rub } from './money'

function calculate(cost:number|null, qty:number, stock:number|null, errors:bigint[], base:bigint) {
  if (cost === null || !Number.isSafeInteger(cost) || cost <= 0)
    return 'Закупка отложена: подтвердите закупочную цену за штуку.'
  if (!Number.isSafeInteger(qty) || qty <= 0 || stock === null || !Number.isSafeInteger(stock) || stock < 0)
    return 'Закупка отложена: нужны объём в штуках и подтверждённый остаток.'
  if (typeof base !== 'bigint' || base <= 0n)
    return 'Закупка отложена: нужен положительный прогноз вклада по SKU.'
  if (errors.length < 3 || errors.some(e => typeof e !== 'bigint'))
    return 'Закупка отложена: нужны минимум три сопоставимые сверки факта с прогнозом по SKU.'

  // Ограничиваем объём по доле сохранившегося вклада, не превращая прогноз в бюджет.
  const worst = errors.reduce((low,e) => e < low ? e : low,0n)
  const stressed = base + worst
  const units = stressed > 0n ? BigInt(qty)*stressed/base : 0n
  const buy = units > BigInt(stock) ? units-BigInt(stock) : 0n
  return {worst,stressed,units,buy,spend:buy*BigInt(cost)}
}

export function cap88(cost:number|null, qty:number, stock:number|null, errors:bigint[], base:bigint):number|null {
  const result = calculate(cost,qty,stock,errors,base)
  return typeof result === 'string' ? null : Number(result.buy)
}

export function guard88(cost:number|null, qty:number, stock:number|null, errors:bigint[], base:bigint):string {
  const result = calculate(cost,qty,stock,errors,base)
  if (typeof result === 'string') return result
  const {worst,stressed,units,buy,spend} = result
  const reason = stressed <= 0n ? 'Худшее отклонение перекрывает прогноз. ' :
    !buy ? 'Остаток покрывает расчётный объём. ' : ''
  return 'Недобор в сценарии: '+rub(-worst)+'. Расчётный объём: '+units+' шт. Остаток: '+stock+
    ' шт. '+reason+'Лимит закупки: '+buy+' шт. на '+rub(spend)+
    '. Это сценарий, не бюджет. Проверьте спрос и свободные деньги.'
}
