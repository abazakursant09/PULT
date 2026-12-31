import { normalize } from './normalize237'
import type { PulseShop, ProfitSku } from './types'
import type { Row236 } from './types236'

export function coverage(shop: PulseShop, rows: Row236[]): string[] {
  const gaps = new Set<string>()
  try {
    normalize(shop.periods, [])
  } catch {
    gaps.add('Загрузите два непересекающихся периода одинаковой длины или два полных месяца в хронологическом порядке.')
  }

  const basis = shop.profitBasis ?? []
  if (!basis.length) gaps.add('Загрузите детализацию продаж и расходов по SKU за оба периода.')
  const expected = new Set(basis)
  const matched = new Map<ProfitSku, Row236>()
  for (const row of rows) {
    if (!expected.has(row.item)) {
      gaps.add('Сверьте строки SKU с текущим отчётом магазина и обновите расчёт.')
      continue
    }
    if (matched.has(row.item)) gaps.add('Устраните повтор строки расчёта по SKU ' + row.item.sku + '.')
    matched.set(row.item, row)
  }

  const seen = new Set<string>()
  for (const item of basis) {
    const sku = item.sku.trim()
    if (!sku || !item.unit.trim()) gaps.add('Заполните SKU и единицы измерения в детализации.')
    if (seen.has(sku)) gaps.add('Сверьте дубли SKU ' + sku + ' в исходном отчёте.')
    seen.add(sku)
    if (item.direct) gaps.add('SKU ' + sku + ': дополните прямые начисления полной сверкой продаж и расходов.')
    const row = matched.get(item)
    if (row?.ready !== true) gaps.add('SKU ' + sku + ': сверьте данные обоих периодов и пересчитайте вклад.')
    if (typeof row?.cost !== 'bigint' || row.cost < 0n) {
      gaps.add('SKU ' + sku + ': укажите подтверждённую себестоимость.')
    }
  }
  for (const partial of shop.partial?.rows ?? []) {
    const missing = partial.missing.filter(s => s.trim()).join('; ')
    gaps.add('SKU ' + partial.sku + ': дополните частичные данные за ' + shop.partial!.period +
      (missing ? ' — ' + missing : ' и сверьте продажи и расходы.'))
  }
  return [...gaps]
}
