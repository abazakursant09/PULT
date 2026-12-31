import { formatDriverMoney as money, roundDriverDivision as round } from './money'
import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Saved } from './types240'

function bounds(period: string): [number, number] | null {
  if (!/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(period)) return null
  const dates = period.split('/')
  const [start, end] = dates.map(day => Date.parse(day))
  if (!(start <= end) || dates.some(day => new Date(day).toISOString().slice(0, 10) !== day)) return null
  return [start, end]
}

export function follow(shop: PulseShop, row: Row236, s: Saved, onMatch?:(delta:bigint)=>void): string | null {
  const { item } = row
  if (!s.scope || shop.costScope !== s.scope || shop.id !== s.store || shop.market !== s.market ||
      item.sku !== s.sku || item.unit !== s.unit) return null
  const matches = shop.profitBasis?.filter(p => p.sku === s.sku && p.unit === s.unit)
  if (!row.ready || item.direct || matches?.length !== 1 || matches[0] !== item ||
      typeof row.before !== 'bigint' || typeof row.after !== 'bigint' || item.pair?.length !== 2) {
    return 'Сверьте товар и расчёт вклада: нет единственной подтверждённой строки.'
  }
  if (shop.periods.length !== 2) return 'Для проверки нужны два периода.'
  const [previous, current] = shop.periods
  if (current === s.period) return 'Это тот же период. Дождитесь следующего отчёта.'
  if (previous !== s.period) return 'Сохранённая база не совпадает с предыдущим периодом. Сверьте отчёты.'
  const a = bounds(previous), b = bounds(current)
  if (!a || !b || b[0] - a[1] !== 86400000 || a[1] - a[0] !== b[1] - b[0]) {
    return 'Нужны последовательные периоды равной длины без пропусков.'
  }
  const [base, now] = item.pair
  if (JSON.stringify(base) !== s.basis || row.before.toString() !== s.after) {
    return 'Исходные данные или вклад изменились. Сверьте сохранённую базу.'
  }
  for (const p of item.pair) {
    if (p.refunds !== 0 || p.previous !== 0 || p.current !== 0) {
      return 'Есть возвраты или не подтверждено их отсутствие. Сравнение отложено.'
    }
    if (![p.qty, p.sales, p.ads, p.delivery, p.fee, p.other].every(Number.isSafeInteger) ||
        p.qty <= 0 || p.sales <= 0 || p.ads < 0 || p.delivery < 0) {
      return 'Сверьте количество продаж и суммы расходов за оба периода.'
    }
  }
  if (!/^(0|[1-9]\d*)$/.test(s.target) || !/^[1-9]\d*$/.test(s.gain) ||
      (s.threshold !== null && (!Number.isSafeInteger(s.threshold) || s.threshold < 0))) {
    return 'Проверьте сохранённую цель, ожидаемый прирост и порог продаж.'
  }
  const target = BigInt(s.target), qty = BigInt(now.qty)
  switch (s.kind) {
    case 'price':
      if (item.net !== false || BigInt(now.sales) !== target * qty) {
        return 'Целевая средняя цена до комиссии не подтверждена.'
      }
      break
    case 'ads':
      if (BigInt(now.ads) !== target) return 'Расходы на рекламу за период не совпали с целью.'
      break
    case 'freight':
      if (round(BigInt(now.delivery), qty) !== round(target, BigInt(base.qty))) {
        return 'Стоимость доставки на единицу не совпала с целью.'
      }
      break
    default:
      return 'Проверьте вид сохранённого действия.'
  }
  const delta = row.after - row.before
  onMatch?.(delta)
  const gap = delta - BigInt(s.gain)
  const volume = s.threshold === null ? 'Порог не задан.' :
    `Порог ${s.threshold} ${item.unit} ${now.qty >= s.threshold ? 'достигнут' : 'не достигнут'}.`
  const advice = delta < 0n ? ' Проверьте, стоит ли откатить изменение.' : ''
  return `Цель совпала. Изменение вклада: ${money(delta, true)}, прогноз: ${money(s.gain, true)}, ` +
    `отклонение: ${money(gap, true)}. Продано: ${now.qty} ${item.unit}. ${volume} ` +
    `Совпадение не доказывает причинную связь.${advice}`
}
