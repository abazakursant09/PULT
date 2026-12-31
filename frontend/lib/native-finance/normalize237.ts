import type { PulseShop } from './types'
import type { Metric236 } from './types236'

const day = 86_400_000

function period(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Укажите период в формате ГГГГ-ММ-ДД/ГГГГ-ММ-ДД.')
  }
  const [start, end] = value.split('/').map(date => {
    const time = Date.parse(date + 'T00:00:00Z')
    if (date.startsWith('0000') || !Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new Error('В периоде указана несуществующая дата.')
    }
    return time
  })
  if (start > end) throw new Error('Начало периода позже окончания.')
  const days = (end - start) / day + 1
  const month = days <= 31 && new Date(start).getUTCDate() === 1 && new Date(end + day).getUTCDate() === 1
  return { start, end, days, month }
}

export function normalize(periods: PulseShop['periods'], metrics: Metric236[]): {
  metrics: Metric236[]; beforeDays: number; afterDays: number
} {
  if (!Array.isArray(periods) || periods.length !== 2) throw new Error('Для сравнения нужны два периода.')
  const first = period(periods[0])
  const second = period(periods[1])
  if (first.end >= second.start) throw new Error('Периоды должны идти по порядку и не пересекаться.')
  const beforeDays = first.days
  const afterDays = second.days
  if (beforeDays !== afterDays && !(first.month && second.month)) {
    throw new Error('Сравнивайте периоды равной длины или два полных календарных месяца.')
  }
  if (!Array.isArray(metrics)) throw new Error('Укажите список показателей.')
  const divisor = BigInt(beforeDays)
  const scaled = metrics.map(metric => {
    if (!metric || !Number.isSafeInteger(metric.before) || !Number.isSafeInteger(metric.after)) {
      throw new Error('Значения показателей должны быть целыми числами в безопасном диапазоне.')
    }
    const magnitude = BigInt(Math.abs(metric.before)) * BigInt(afterDays)
    const rounded = (magnitude + divisor / 2n) / divisor
    const before = Number(metric.before < 0 ? -rounded : rounded)
    if (!Number.isSafeInteger(before)) throw new Error('Пересчёт показателя превышает предел точности.')
    return { ...metric, before }
  })
  return { metrics: scaled, beforeDays, afterDays }
}
