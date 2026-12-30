import type { PulseShop } from './types'
import type { Metric236, Risk236 } from './types236'

function period(value: string): [number, number] {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error('Укажите период в формате ГГГГ-ММ-ДД/ГГГГ-ММ-ДД.')
  }
  const [start, end] = value.split('/').map(date => {
    const time = Date.parse(date + 'T00:00:00Z')
    if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== date) {
      throw new Error('В периоде указана несуществующая дата.')
    }
    return time
  })
  if (start > end) throw new Error('Начало периода позже окончания.')
  return [start, end]
}

// Magnitudes of individual adverse changes, not attributable profit losses.
export function risks(shop: PulseShop, metrics: Metric236[]): Risk236[] {
  if (!Array.isArray(shop?.periods) || shop.periods.length !== 2) {
    throw new Error('Для сравнения нужны два периода.')
  }
  const [a, b] = period(shop.periods[0])
  const [c, d] = period(shop.periods[1])
  if (b >= c || b - a !== d - c) {
    throw new Error('Нужны непересекающиеся периоды равной длины в хронологическом порядке.')
  }
  return adverseChanges(metrics)
}

export function adverseChanges(metrics:Metric236[]):Risk236[]{
  if (!Array.isArray(metrics)) throw new Error('Укажите список показателей.')
  const result: Risk236[] = []
  const seen = new Set<string>()
  for (const metric of metrics) {
    if (!metric || ![metric.key, metric.label, metric.ref].every(v => typeof v === 'string' && v.trim()) ||
        (metric.direction !== 'up' && metric.direction !== 'down')) {
      throw new Error('Проверьте ключ, название, источник и направление показателя.')
    }
    const key = metric.key.trim()
    if (seen.has(key)) throw new Error('Ключ показателя повторяется.')
    seen.add(key)
    const { before, after, direction } = metric
    if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after)) {
      throw new Error('Суммы должны быть целыми числами копеек в безопасном диапазоне.')
    }
    const loss = direction === 'up' ? after - before : before - after
    if (!Number.isSafeInteger(loss)) throw new Error('Изменение суммы выходит за пределы точного расчёта.')
    if (loss > 0) result.push({ ...metric, loss })
  }
  return result.sort((x, y) => y.loss - x.loss)
}
