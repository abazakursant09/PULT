import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

const categories = [
  ['commission', 'Комиссия'], ['logistics', 'Логистика'], ['ads', 'Реклама'],
  ['storage', 'Хранение'], ['other', 'Прочие'], ['refunds', 'Возвраты'],
] as const

export function cost82(rows: Econ82[], store: string): Insight[] {
  const latest = new Map<string, Econ82[]>()
  for (const row of rows) {
    const group = latest.get(row.sku)
    if (!group || group[0].period < row.period) latest.set(row.sku, [row])
    else if (group[0].period === row.period) group.push(row)
  }

  return Array.from(latest, ([sku, group]): Insight => {
    const row = group[0]
    const { period, sales, net, cogs, extra, profit, reason } = row
    const scope = { store, sku, group: 'Разбор', title: 'Стоимость продаж за период' }
    const refs = [...new Set(group.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (action: string): Insight => ({ ...scope, status: 'hold', amount: null,
      detail: period + '. Стоимость продаж не подтверждена.' + source, action })
    if (group.length !== 1) return hold('Сверьте повторные отчёты по SKU за последний период.')
    if (sales === null || net === null || !Number.isSafeInteger(sales) || sales < 0 || !Number.isSafeInteger(net))
      return hold(reason || 'Сверьте валовые продажи и итог начислений по товару.')
    if ([cogs, extra, ...categories.map(([key]) => row[key])].some(n =>
      n !== null && (!Number.isSafeInteger(n) || n < 0)))
      return hold('Сверьте знаки и суммы расходов в копейках.')

    const withheld = BigInt(sales) - BigInt(net)
    let rest = withheld
    const parts: string[] = [], absent: string[] = []
    for (const [key, label] of categories) {
      const value = row[key]
      if (value === null) {
        absent.push(label)
        continue
      }
      rest -= BigInt(value)
      parts.push(label + ': ' + rub(BigInt(value)))
    }
    parts.push('Неразделённый остаток: ' + rub(rest))
    // The breakdown explains the ledger difference; only seller costs are additional.
    let amount = withheld
    const seller: string[] = [], missing: string[] = []
    for (const [label, value] of [['Себестоимость', cogs], ['Доп. затраты продавца', extra]] as const) {
      if (value === null) missing.push(label)
      else {
        amount += BigInt(value)
        seller.push(label + ': ' + rub(BigInt(value)))
      }
    }
    if (profit !== null && (!Number.isSafeInteger(profit) ||
        (!missing.length && BigInt(sales) - amount !== BigInt(profit))))
      return hold('Сверьте итог прибыли с начислениями, себестоимостью и дополнительными затратами.')
    const partial = missing.length > 0 || !!reason
    return { ...scope, status: partial ? 'check' : 'fact', amount,
      title: partial ? 'Известная часть стоимости продаж' : scope.title,
      detail: `${period}. Выручка ${rub(BigInt(sales))} минус начисления ${rub(BigInt(net))} = ${rub(withheld)}. ` +
        parts.join('; ') + '. ' + (absent.length ? 'Без отдельной суммы: ' + absent.join(', ') + '. ' : '') +
        (seller.length ? seller.join('; ') + '. ' : '') + 'Итого по известным затратам: ' + rub(amount) + '.' +
        (profit !== null && !partial ? ' Прибыль: ' + rub(BigInt(profit)) + '.' : '') + source,
      action: partial ? [reason, missing.length ? 'Подтвердите: ' + missing.join(', ') + '.' : ''].filter(Boolean).join(' ') :
        rest !== 0n ? 'Сверьте остаток по строкам XLSX. Он уже включён в итог.' :
          'Не вычитайте статьи площадки повторно: они уже учтены в начислениях.' }
  })
}
