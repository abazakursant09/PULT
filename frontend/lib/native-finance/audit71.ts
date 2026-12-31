import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

type Section = { name: string; rows: Insight[] }

export function audit71(sections: Section[]): Insight[] {
  const report = (status: Insight['status'], detail: string, action: string, amount: bigint | null = null): Insight[] =>
    [{ group: 'Разбор', title: 'Сверка вклада товаров', status, detail, action, amount }]
  const hold = (source: string) => report('hold', 'Не подтверждён вклад: ' + source + '.',
    'Проверьте охват SKU, расходы и себестоимость за один период.')
  const totals = sections[37]?.rows.filter(r => r.title === 'Вклад по товарам') ?? []
  const total = totals[0]
  if (totals.length !== 1 || total.status !== 'fact' || typeof total.amount !== 'bigint')
    return hold('итог по товарам')

  const products = new Map<string, bigint>()
  let sum = 0n
  for (const index of [21, 22]) {
    const source = index === 21 ? 'расчёт по товару' : 'рейтинг'
    const seen = new Set<string>()
    for (const row of sections[index]?.rows ?? []) {
      if (row.status === 'model') continue
      // В рейтинге check отмечает также подтверждённый убыток или снижение.
      if (!row.store?.trim() || !row.sku?.trim() || typeof row.amount !== 'bigint' ||
          !(row.status === 'fact' || (index === 22 && row.status === 'check'))) return hold(source)
      const key = JSON.stringify([row.store, row.sku])
      const label = row.store + ' / ' + row.sku
      if (seen.has(key)) return report('check', 'Повтор: ' + label + '.', 'Уберите дубль: ' + source + '.')
      seen.add(key)
      if (index === 21) {
        products.set(key, row.amount)
        sum += row.amount
      } else {
        const value = products.get(key)
        if (value === undefined) return hold('расчёт по товару ' + label)
        if (value !== row.amount) return report('check',
          label + ': расчёт ' + rub(value) + ', рейтинг ' + rub(row.amount) + '.',
          'Сверьте расходы и себестоимость SKU.', value - row.amount)
      }
    }
    if (!seen.size || seen.size !== products.size) return hold(source)
  }
  if (sum !== total.amount) return report('check',
    'По SKU ' + rub(sum) + ', в итоге ' + rub(total.amount) + '.',
    'Сверьте список магазинов и товаров до общих расходов.', sum - total.amount)
  return report('fact', 'По SKU, в рейтинге и в итоге совпало: ' + rub(sum) + '.',
    'Для чистой прибыли отдельно учтите общие расходы.', sum)
}
