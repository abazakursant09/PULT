import type { Econ82 } from './economy82'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

export function buy83(rows: Econ82[], store: string): Insight[] {
  const period = rows.reduce((last, r) => r.period > last ? r.period : last, '')
  const current = new Map<string, Econ82[]>()
  for (const r of rows) {
    if (r.period !== period) continue
    const group = current.get(r.sku) ?? []
    group.push(r)
    current.set(r.sku, group)
  }
  return Array.from(current, ([sku, group]): Insight => {
    const scope = { store, sku, group: 'Разбор', title: 'Предельная закупочная цена', amount: null }
    const refs = [...new Set(group.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const hold = (detail: string, action: string): Insight =>
      ({ ...scope, status: 'hold', detail: period + ' · ' + detail + source, action })
    const { reason, qty, unit, profit, sales, cogs, net, extra } = group[0]
    if (group.length !== 1 || !sku.trim() || !period || !refs.length)
      return hold('Нет однозначной строки товара.', 'Сверьте SKU, период, повторы и ссылки на XLSX.')
    if (reason || qty === null || qty <= 0 || unit === null || unit < 0 || profit === null ||
        ![qty, unit, profit].every(Number.isSafeInteger))
      return hold(reason || 'Нет подтверждённой базы расчёта.', 'Сверьте количество, закупочную цену и вклад за период.')

    const count = BigInt(qty), price = BigInt(unit), base = BigInt(profit)
    const available = base + price * count
    if ((cogs !== null && (!Number.isSafeInteger(cogs) || BigInt(cogs) !== price * count)) ||
        (net !== null && extra !== null && (!Number.isSafeInteger(net) || !Number.isSafeInteger(extra) ||
          BigInt(net) - BigInt(extra) !== available)))
      return hold('Суммы расходятся.', 'Сверьте себестоимость партии, начисления и дополнительные расходы.')

    function scenario(label: string, target: bigint) {
      if (available < target)
        return label + ': даже при бесплатной закупке не хватает ' + rub(target - available) + '.'
      const cap = (available - target) / count
      const cut = price > cap ? price - cap : 0n
      const gain = cut * count
      const bps = cut ? (cut * 10000n + price - 1n) / price : 0n
      const discount = cut ? 'скидка от ' + rub(cut) + '/шт. (' + bps / 100n + ',' +
        String(bps % 100n).padStart(2, '0') + '% с округлением вверх)' : 'скидка не нужна'
      return label + ': до ' + rub(cap) + '/шт., ' + discount + '. Эффект за период: ' +
        rub(gain, true) + ', вклад: ' + rub(base + gain) + '.'
    }
    const zero = scenario('Безубыточность', 0n)
    if (sales === null || !Number.isSafeInteger(sales) || sales <= 0)
      return hold(zero, 'Для маржи 10% подтвердите положительные валовые продажи за период.')
    const target = (BigInt(sales) + 9n) / 10n
    return { ...scope, status: available < 0n ? 'check' : 'model',
      detail: period + ' · ' + qty + ' шт. по ' + rub(price) + '. Вклад сейчас: ' + rub(base) +
        '.\n' + zero + '\n' + scenario('Маржа 10% от продаж', target) +
        ' Объём, выручка и прочие расходы неизменны. Эффекты не складывайте.' + source,
      action: available < target ? 'Одной скидки для 10% недостаточно. Проверьте цену продажи и удержания.'
        : base >= target ? 'Цель достигнута. Проверьте условия следующей партии.'
        : 'Согласуйте с поставщиком цену за штуку не выше ' + rub((available - target) / count) + '.' }
  })
}
