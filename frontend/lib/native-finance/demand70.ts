import type { Row70 } from './input70'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

const day = 86_400_000

function span(period: string) {
  const parts = period.split('/')
  if (parts.length !== 2) return null
  const [start, end] = parts.map(s => Date.parse(s))
  if (!(start <= end) || [start, end].some((t, i) => new Date(t).toISOString().slice(0, 10) !== parts[i])) return null
  const month = parts[0].endsWith('-01') && parts[0].slice(0, 7) === parts[1].slice(0, 7) &&
    new Date(end + day).getUTCDate() === 1
  return { start, end, month }
}

function estimate(row: Row70): Insight {
  const { store, sku, period, past } = row
  const scope = { store, sku, group: 'Закупки', amount: null }
  const hold = (detail: string): Insight => ({ ...scope, status: 'hold', title: 'Спрос не рассчитан',
    detail, action: 'Сверьте количество выкупов за три полных соседних периода без повторов.' })
  const current = span(period)
  if (!current || row.qty === null || !Number.isSafeInteger(row.qty) || row.qty < 0) {
    return hold('Не подтверждены период или число выкупов.')
  }
  const next = current.end + day
  const target = new Date(next).toISOString().slice(0, 10)
  const recent = [row.qty]
  const seasonal: number[] = []
  let boundary = current.start
  let continuous = true
  let error = 0n, checks = 0n
  for (let i = past.length - 1; i >= 0; i--) {
    const p = past[i]
    const history = span(p.period)
    if (!history || history.end >= boundary || !Number.isSafeInteger(p.qty) || p.qty < 0) {
      return hold('В истории есть пересечение, повтор или некорректные данные.')
    }
    const sameCycle = current.month ? history.month : history.end - history.start === current.end - current.start
    continuous = continuous && sameCycle && history.end + day === boundary
    boundary = history.start
    if (continuous && recent.length < 3) recent.push(p.qty)
    if (!sameCycle) continue
    if (current.month && p.period.slice(5, 7) === target.slice(5, 7)) seasonal.push(p.qty)
    if (typeof p.forecast === 'bigint' && typeof p.net === 'bigint') {
      const delta = p.net - p.forecast
      error += delta < 0n ? -delta : delta
      checks++
    }
  }
  if (recent.length < 3) return hold('Недостаточно последовательных сопоставимых циклов.')

  const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor((values.length - 1) / 2)]
  const base = median(recent)
  const seasonalEnough = seasonal.length >= 2
  const qty = seasonalEnough ? median(seasonal) : base
  const horizon = current.month ? target.slice(0, 7) : String((current.end - current.start) / day + 1) + ' дн. с ' + target
  const evidence = seasonalEnough
    ? 'По тому же месяцу прошлых лет: ' + seasonal.length + ' наблюд., нижняя медиана ' + qty + ' шт.'
    : 'Сезонность не подтверждена.'
  const accuracy = checks
    ? 'Средняя абсолютная ошибка прогноза вклада: ' + rub(round(error, checks)) + ' (сверок: ' + checks + ').'
    : 'Нет сверенных прогнозов вклада.'
  return { ...scope, status: 'model', title: 'Ориентир спроса: ' + qty + ' шт.',
    detail: horizon + '. Медиана выкупов за 3 цикла: ' + base + ' шт. ' + evidence + ' ' + accuracy,
    action: 'Это не заказ. Перед закупкой проверьте остатки, поставки в пути и дни без товара. Ошибка в рублях не меняет число штук.' }
}

export function demand70(rows: Row70[]): Insight[] {
  return rows.map(estimate)
}
