import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision } from './money'
import { normalize } from './normalize237'

const expenses = [
  ['cogs', 'Себестоимость'], ['extra', 'Дополнительные расходы'],
  ['ads', 'Реклама'], ['logistics', 'Логистика'], ['refunds', 'Возвраты'],
  ['commission', 'Комиссия'], ['storage', 'Хранение'], ['other', 'Прочие удержания'],
] as const

export function bridge82(rows: Econ82[], store: string): Insight[] {
  const groups = new Map<string, Econ82[]>()
  for (const row of rows) {
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku, group)
  }
  return Array.from(groups, ([sku, items]): Insight => {
    items.sort((a, b) => a.period.localeCompare(b.period))
    const scope = { store, sku, group: 'Разбор', title: 'Изменение прибыли по SKU' }
    const refs = [...new Set(items.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const periods = items.map(r => r.period)
    const span = periods.join(' → ') + '. '
    const hold = (action: string): Insight => ({ ...scope, status: 'hold', amount: null,
      detail: span + 'Изменение прибыли не рассчитано.' + source, action })
    if (items.length !== 2) return hold('Нужна одна строка SKU за каждый из двух периодов.')
    const [a, b] = items
    try {
      normalize(periods, []) // Validate dates only: reconcile actual totals, not daily projections.
    } catch (error) {
      return hold(error instanceof Error ? error.message : 'Сверьте периоды отчётов.')
    }
    if ((a.barcode && b.barcode && a.barcode !== b.barcode) ||
        (a.pack !== null && b.pack !== null && a.pack !== b.pack))
      return hold('Изменились штрихкод или упаковка. Сверьте товар и единицы продажи.')
    if (a.profit === null || b.profit === null || items.some(r => r.reason || !Number.isSafeInteger(r.profit)))
      return hold(items.filter(r => r.reason).map(r => r.period + ': ' + r.reason).join('; ') ||
        'Подтвердите прибыль за оба периода.')
    for (const r of items) {
      if ([r.net, r.qty, r.sales, ...expenses.map(([field]) => r[field])]
        .some(n => n !== null && !Number.isSafeInteger(n))) return hold('Сверьте суммы в копейках и количество.')
      if (r.net !== null && r.cogs !== null && r.extra !== null &&
          BigInt(r.net) - BigInt(r.cogs) - BigInt(r.extra) !== BigInt(r.profit!))
        return hold('Прибыль не сходится с начислениями за вычетом себестоимости и дополнительных расходов.')
    }

    const amount = BigInt(b.profit) - BigInt(a.profit)
    const parts: [string, bigint][] = []
    const missing: string[] = []
    if (a.sales !== null && b.sales !== null) {
      const sales = BigInt(b.sales) - BigInt(a.sales)
      if (a.qty !== null && b.qty !== null && a.qty > 0 && b.qty > 0) {
        const volume = roundDriverDivision(BigInt(a.sales) * (BigInt(b.qty) - BigInt(a.qty)), BigInt(a.qty))
        parts.push(['Количество', volume], ['Средняя цена', sales - volume])
      } else {
        parts.push(['Продажи без разбивки', sales])
        missing.push('количество и средняя цена')
      }
    } else missing.push('продажи, количество и средняя цена')
    for (const [field, label] of expenses) {
      const before = a[field], after = b[field]
      if (before === null || after === null) missing.push(label)
      else parts.push([label, BigInt(before) - BigInt(after)])
    }
    const rest = amount - parts.reduce((sum, [, value]) => sum + value, 0n)
    parts.push(['Остаток', rest])
    const [worst, effect] = parts.reduce((min, part) => part[1] < min[1] ? part : min)
    return { ...scope, status: missing.length || rest !== 0n ? 'check' : 'fact', amount,
      detail: span + 'Прибыль: ' + rub(BigInt(a.profit)) + ' → ' + rub(BigInt(b.profit)) +
        '. Изменение: ' + rub(amount, true) + '. ' +
        parts.map(([label, value]) => label + ': ' + rub(value, true)).join('; ') + '.' +
        (a.qty && b.qty && a.sales !== null && b.sales !== null
          ? ' Количество оценено по прежней средней цене, себестоимость — за весь период.' : '') +
        (missing.length ? ' Не выделены: ' + missing.join(', ') + '.' : '') + source,
      action: (effect < 0n ? 'Сначала сверьте «' + worst + '» (' + rub(effect) + ') по исходным строкам. ' : '') +
        (rest !== 0n ? 'Раскройте остаток по операциям XLSX. ' : '') +
        'Удержания уже входят в начисления. Разница не доказывает причину.' }
  })
}
