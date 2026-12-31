import type { Econ82 } from './economy82'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import { compute82 } from './profit82'

export function full87(period:string):boolean {
  if (!/^\d{4}-\d{2}-01\/\d{4}-\d{2}-\d{2}$/.test(period)) return false
  const start = new Date(period.slice(0,10)+'T00:00:00Z')
  return Number.isFinite(start.setUTCMonth(start.getUTCMonth()+1,0)) &&
    start.toISOString().slice(0,10)===period.slice(-10)
}

export function revision87(r:Econ82):string {
  return JSON.stringify([r.sku,r.period,r.pack,r.barcode,r.qty,r.sales,r.net,r.unit,r.cogs,r.extra,
    r.profit,r.commission,r.ads,r.logistics,r.storage,r.other,r.refunds])
}

export type Saved87 = {
  store:string; sku:string; target:string; pack:number|null; barcode:string|null
  low:string; base:string; high:string
}

export function score87(saved:Saved87,store:string,actual:Econ82):
  {error:bigint;absolute:bigint;inside:boolean;note:string}|string {
  if (!store.trim() || saved.store !== store) return 'Не совпадает магазин.'
  if (!saved.sku.trim() || saved.sku !== actual.sku) return 'Не совпадает SKU.'
  if (!full87(saved.target) || saved.target !== actual.period) return 'Нужен полный целевой месяц прогноза.'
  if (saved.pack !== actual.pack || saved.barcode !== actual.barcode ||
      (saved.pack !== null && (!Number.isSafeInteger(saved.pack) || saved.pack <= 0)) ||
      (saved.barcode !== null && !saved.barcode.trim()))
    return 'Сверьте упаковку и штрихкод товара.'
  if (actual.reason || actual.profit === null || !Number.isSafeInteger(actual.profit) ||
      !actual.refs?.some(s=>s.trim()) || compute82(actual).profit!==actual.profit)
    return 'Нет подтверждённого фактического вклада.'
  const values = [saved.low,saved.base,saved.high]
  if (!values.every(s => typeof s === 'string' && /^[+-]?[0-9]+$/.test(s)))
    return 'Прогноз должен быть задан в целых копейках.'
  const [low,base,high] = values.map(s => BigInt(s))
  if (low > base || base > high) return 'Нарушен порядок границ прогноза.'

  const fact = BigInt(actual.profit)
  const error = fact-base
  const absolute = error < 0n ? -error : error
  const inside = low <= fact && fact <= high
  let percent = 'При нулевом или отрицательном плане процент не рассчитан.'
  if (base > 0n) {
    const bp = round(absolute*10000n,base)
    const sign = bp === 0n ? '' : error < 0n ? '−' : '+'
    percent = 'Отклонение от плана: '+sign+String(bp/100n)+','+String(bp%100n).padStart(2,'0')+'%.'
  }
  const note = 'Факт: '+rub(fact)+', план: '+rub(base)+'. Факт минус план: '+rub(error,true)+
    '. '+percent+' Факт '+(inside ? 'в диапазоне прогноза.' : 'вне диапазона прогноза.')
  return {error,absolute,inside,note}
}
