import type {Econ82} from './economy82'
import {roundDriverDivision as round} from './money'

const components = [
  ['sales','Цена',1n],
  ['commission','Комиссия',-1n],
  ['logistics','Логистика',-1n],
  ['refunds','Возвраты',-1n],
  ['cogs','Себестоимость',-1n],
  ['ads','Реклама',-1n],
  ['extra','Расходы вне отчёта',-1n],
] as const

const valid = (x:number|null):x is number => x !== null && Number.isSafeInteger(x) && x >= 0

export function basis88(old:Econ82, now:Econ82, qty:number, base:bigint) {
  if (!valid(qty)) throw Error('Проверьте объём прогноза.')
  const same = old.sku === now.sku && old.pack === now.pack && old.barcode === now.barcode
  function projected(field:typeof components[number][0]):string|null {
    const a = old.qty, b = now.qty, x = old[field], y = now[field]
    if (!same || !valid(a) || !valid(b) || !a || !b || !valid(x) || !valid(y)) return null
    // Равный вес двух удельных сумм. Округляем только итог статьи.
    const sum = BigInt(x)*BigInt(b) + BigInt(y)*BigInt(a)
    return String(round(sum*BigInt(qty),2n*BigInt(a)*BigInt(b)))
  }
  return {sku:now.sku,pack:now.pack,barcode:now.barcode,qty,base:String(base),
    sales:projected('sales'),commission:projected('commission'),
    logistics:projected('logistics'),refunds:projected('refunds'),
    cogs:projected('cogs'),ads:projected('ads'),extra:projected('extra')}
}

export function bridge88(basis:ReturnType<typeof basis88>, actual:Econ82):Record<string,bigint> {
  const result:Record<string,bigint> = {}
  if (actual.profit === null || !Number.isSafeInteger(actual.profit) || actual.reason ||
      actual.sku !== basis.sku || actual.pack !== basis.pack || actual.barcode !== basis.barcode) return result
  const base = BigInt(basis.base)
  let residual = BigInt(actual.profit)-base
  if (valid(basis.qty) && basis.qty > 0 && valid(actual.qty)) {
    const planned = BigInt(basis.qty), sold = BigInt(actual.qty)
    result['Объём'] = round(base*(sold-planned),planned)
    residual -= result['Объём']
    for (const [field,label,sign] of components) {
      const expected = basis[field], observed = actual[field]
      if (expected == null || !valid(observed) || (field === 'sales' && !sold)) continue
      const delta = sign*(BigInt(observed)-round(BigInt(expected)*sold,planned))
      result[label] = delta
      residual -= delta
    }
  }
  result['Прочие изменения'] = residual
  return result
}
