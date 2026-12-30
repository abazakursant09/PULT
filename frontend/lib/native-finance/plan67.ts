import type { Input67 } from './input67'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

function same(a: Input67, b: Input67) {
  return a.net === b.net && a.previous === b.previous && a.cost === b.cost &&
    a.qty === b.qty && a.sales === b.sales && a.ads === b.ads &&
    JSON.stringify(a.missing) === JSON.stringify(b.missing)
}

export function plan67(rows: Input67[]): Insight[] {
  const unique = new Map<string, Input67>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    if (!row.store.trim() || !row.sku.trim()) continue
    const key = JSON.stringify([row.store, row.sku, row.period])
    const prior = unique.get(key)
    if (!prior) unique.set(key, row)
    else if (!same(prior, row)) conflicts.add(key)
  }

  const plan: Insight[] = []
  for (const [key, row] of unique) {
    const { store, sku, period, net, previous } = row
    const missing = new Set(row.missing)
    if (!period.trim()) missing.add('период отчёта')
    if (row.cost === null || row.cost < 0n) missing.add('себестоимость')
    if (typeof net !== 'bigint' && !missing.size) missing.add('вклад после себестоимости')
    if (typeof previous !== 'bigint') missing.add('прошлый вклад при той же закупочной цене')
    if (conflicts.has(key) || missing.size || typeof net !== 'bigint' || typeof previous !== 'bigint') {
      plan.push({ store, sku, group: 'Неполные данные', status: 'hold', amount: null,
        title: 'Нужна сверка · ' + sku,
        detail: [period, conflicts.has(key) ? 'Данные по SKU расходятся.' : 'Сравнение недоступно.'].join(' '),
        action: conflicts.has(key) ? 'Сверьте спорные строки и оставьте одну версию за период.'
          : 'Проверьте: ' + [...missing].join(', ') + '. Затем повторите сравнение.' })
      continue
    }

    const delta = net - previous
    const title = delta < 0n ? 'Вклад снизился' : delta > 0n ? 'Вклад вырос' : 'Вклад не изменился'
    const target = net < 0n ? 0n : delta < 0n ? previous : net
    plan.push({ store, sku, group: 'План', status: 'fact', amount: delta,
      title: title + ' · ' + sku,
      detail: period + ' · Вклад после себестоимости: ' + rub(previous) + ' → ' + rub(net) +
        '. Изменение: ' + rub(delta, true) + '. Причина не установлена.',
      action: 'Сверьте выкупы и расходы. В следующем равном периоде при той же закупочной цене проверьте, ' +
        'достиг ли вклад ' + rub(target) + '.' })
  }

  return plan.sort((a, b) => {
    const x = a.amount, y = b.amount
    if (x !== y) {
      if (x === null || y === null) return x === null ? 1 : -1
      if (x < 0n || y < 0n) return x < y ? -1 : 1
      return x > y ? -1 : 1
    }
    return a.store!.localeCompare(b.store!) || a.sku!.localeCompare(b.sku!) || a.detail.localeCompare(b.detail)
  })
}
