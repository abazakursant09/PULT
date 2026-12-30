import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Quality76 } from './quality76'
import type { Insight } from './types250'

function month(period: string) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])(?:-01\/\1-\2-(\d{2}))?$/.exec(period)
  if (!match || match[1] === '0000') return null
  const start = new Date(period.slice(0, 7) + '-01T00:00:00Z')
  const next = new Date(start)
  next.setUTCMonth(next.getUTCMonth() + 1)
  const days = (next.getTime() - start.getTime()) / 86400000
  if (match[3] && Number(match[3]) !== days) return null
  return { start: start.getTime(), next: next.getTime(), days }
}

function summarize(rows: Quality76[]) {
  const lots = new Map<string, { sold: number; returns: number; supplier: string }>()
  let sold = 0n, loss = 0n
  for (const r of rows) {
    const lot = lots.get(r.lot)
    if (!r.lot.trim() || !Number.isSafeInteger(r.sold) || r.sold <= 0 ||
        !r.refs.some(s => s.trim()) || (lot && (lot.sold !== r.sold || lot.supplier !== r.supplier))) return null
    if (!lot) sold += BigInt(r.sold)
    const returns = (lot?.returns ?? 0) + 1
    if (returns > r.sold) return null
    lots.set(r.lot, { sold: r.sold, returns, supplier: r.supplier })
    if (r.reverse === null || ![r.reverse, r.damage, r.markdown, r.reimbursed]
      .every(n => Number.isSafeInteger(n) && n >= 0)) return null
    loss += BigInt(r.reverse) + BigInt(r.damage) + BigInt(r.markdown) - BigInt(r.reimbursed)
  }
  const pct = round(BigInt(rows.length) * 10000n, sold)
  const rate = String(pct / 100n) + ',' + String(pct % 100n).padStart(2, '0') + '%'
  return { sold, loss, text: rows.length + ' из ' + sold + ' (' + rate + '), потери ' + rub(loss) }
}

export function rate76(rows: Quality76[], store: string): Insight[] {
  const periods = [...new Set(rows.map(r => r.period))].sort().slice(-2)
  const current = periods[periods.length - 1], previous = periods[periods.length - 2]
  const a = month(previous), b = month(current)
  const groups = new Map<string, Quality76[]>()
  for (const row of rows) {
    if (!periods.includes(row.period)) continue
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku, group)
  }

  return Array.from(groups, ([sku, group]): Insight => {
    const scope = { store, sku, group: 'Разбор', title: 'Доля возвратов · ' + sku }
    const refs = [...new Set(group.flatMap(r => r.refs.map(s => s.trim()).filter(Boolean)))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (detail: string, action: string): Insight =>
      ({ ...scope, status: 'hold', amount: null, detail: detail + source, action })
    const before = group.filter(r => r.period === previous)
    const after = group.filter(r => r.period === current)
    if (!a || !b || a.next !== b.start || a.days !== b.days || !before.length || !after.length)
      return hold('Нет двух сопоставимых месяцев для SKU. Пропуск не означает ноль возвратов.',
        'Загрузите два соседних полных месяца одинаковой длины.')
    const x = summarize(before), y = summarize(after)
    if (!store.trim() || !sku.trim() || !x || !y)
      return hold('Не удалось сверить продажи и потери по партиям.',
        'Проверьте SKU, продажи каждой партии, расходы и возмещения по документам.')

    const expected = round(x.loss * y.sold, x.sold)
    const effect = expected - y.loss
    return { ...scope, status: 'fact', amount: effect,
      detail: previous + ': ' + x.text + '. ' + current + ': ' + y.text +
        '. На нынешнем объёме продаж при прежних потерях на штуку было бы ' + rub(expected) +
        '. Разница (ориентир минус факт): ' + rub(effect, true) +
        '. Учтены только представленные партии. Причина изменения не установлена.' + source,
      action: 'Сверьте состав партий и причины возвратов. Плюс означает меньшие потери на том же объёме.' }
  })
}
