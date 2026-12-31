import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const categories = [
  ['commission', 'Комиссия'], ['logistics', 'Логистика'], ['ads', 'Реклама'],
  ['storage', 'Хранение'], ['other', 'Прочие'], ['refunds', 'Возвраты'],
] as const

export function quality87(r: Econ82): { unit: bigint; note: string; gaps: string[] } | string {
  const { net, profit, qty, cogs, extra, sales } = r
  if (r.reason.trim()) return r.reason
  if (!r.refs?.some(ref => ref.trim())) return 'Укажите источник начислений по SKU.'
  if (qty === null || !Number.isSafeInteger(qty) || qty <= 0)
    return 'Подтвердите положительное целое количество проданных единиц.'
  if (net === null || profit === null || !Number.isSafeInteger(net) || !Number.isSafeInteger(profit))
    return 'Сверьте итог начислений и вклад за период.'
  if (cogs === null || extra === null || ![cogs, extra].every(n => Number.isSafeInteger(n) && n >= 0))
    return 'Подтвердите себестоимость и дополнительные расходы продавца, включая явные нули.'
  const total = BigInt(profit), count = BigInt(qty)
  if (BigInt(net) - BigInt(cogs) - BigInt(extra) !== total)
    return 'Вклад не совпадает с начислениями за вычетом себестоимости и дополнительных расходов.'

  // BigInt division truncates toward zero, not toward minus infinity.
  const unit = total / count - (total % count < 0n ? 1n : 0n)
  const gaps: string[] = [], parts: string[] = []
  let known = 0n
  for (const [key, label] of categories) {
    const value = r[key]
    if (value === null) {
      gaps.push(label)
      continue
    }
    if (!Number.isSafeInteger(value) || value < 0) return 'Сверьте сумму по статье «' + label + '».'
    known += BigInt(value)
    parts.push(label + ': ' + rub(BigInt(value)))
  }
  if (sales === null) gaps.push('Валовые продажи')
  else {
    if (!Number.isSafeInteger(sales) || sales < 0) return 'Сверьте сумму валовых продаж.'
    const withheld = BigInt(sales) - BigInt(net)
    parts.unshift('Продажи минус начисления: ' + rub(withheld))
    const rest = withheld - known
    if (rest !== 0n) gaps.push('Неразделённый остаток: ' + rub(rest))
  }
  const note = 'Вклад до налогов и постоянных расходов: ' + rub(total) + ' за ' + count +
    ' шт., на единицу вниз до копейки: ' + rub(unit) + '. ' +
    [...parts, 'Раскрыто: ' + rub(known)].join('; ') + '. Статьи уже учтены в начислениях.' +
    (gaps.length ? ' Расчёт условный. Сверьте: ' + gaps.join('; ') + '.' : '')
  return { unit, note, gaps }
}
