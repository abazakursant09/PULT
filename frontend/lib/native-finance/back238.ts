import type { PulseShop } from './types'
import type { Row236 } from './types236'
import type { Finding } from './types238'

type ReturnRow = {
  sku: string | null
  order: string | null
  ref: string
  status: 'open' | 'review' | 'hold' | 'closed'
  outstanding: number | null
}
type Shop = PulseShop & { returns219?: { items: ReturnRow[] } }

export function back(shop: PulseShop, rows: Row236[]): Finding[] {
  const items = (shop as Shop).returns219?.items ?? []
  const result: Finding[] = []
  const identity = (sku: string) => ({
    id: JSON.stringify([shop.id, 'back', sku]), kind: 'back' as const, sku, tab: 4,
  })

  if (items.length) {
    // Repeated evidence cannot establish a second order. Conflicts prove neither case.
    const owners = new Map<string, string>()
    const cases = new Map<string, Map<string, ReturnRow | null>>()
    for (const item of items) {
      const sku = item.sku?.trim(), order = item.order?.trim(), ref = item.ref?.trim()
      if (!sku || !order || !ref) continue
      const key = JSON.stringify([sku, order])
      owners.set(ref, owners.has(ref) && owners.get(ref) !== key ? '' : key)
      const orders = cases.get(sku) ?? new Map<string, ReturnRow | null>()
      const prior = orders.get(order)
      if (prior === undefined) orders.set(order, item)
      else if (prior && (prior.status !== item.status || prior.outstanding !== item.outstanding)) {
        orders.set(order, null)
      }
      cases.set(sku, orders)
    }
    for (const [sku, orders] of cases) {
      let amount = 0
      const refs: string[] = []
      for (const [order, item] of orders) {
        if (!item || item.status !== 'open' || item.outstanding === null ||
            !Number.isSafeInteger(item.outstanding) || item.outstanding <= 0 ||
            owners.get(item.ref.trim()) !== JSON.stringify([sku, order])) continue
        amount += item.outstanding
        if (!Number.isSafeInteger(amount)) throw new Error('Сумма по возвратам превышает предел точного расчёта.')
        refs.push('Заказ ' + order + ' · ' + item.ref)
      }
      if (refs.length < 2) continue
      result.push({
        ...identity(sku), level: 'confirmed', amount,
        title: 'Повторные возвраты с непокрытым остатком по SKU ' + sku,
        detail: 'Открытых заказов: ' + refs.length + '. Сверьте оприходование и компенсации по каждому возврату.',
        ref: refs.join('; '),
      })
    }
    return result
  }

  const basis = new Set(shop.profitBasis ?? [])
  const seen = new Set<string>()
  for (const { item } of rows) {
    if (!basis.has(item) || !item.sku?.trim() || seen.has(item.sku)) continue
    const [previous, current] = item.pair
    const before = Math.abs(previous.refunds), after = Math.abs(current.refunds)
    if (!Number.isSafeInteger(before) || !Number.isSafeInteger(after) || !before || !after) continue
    seen.add(item.sku)
    result.push({
      ...identity(item.sku), level: 'signal', amount: after,
      title: 'Проверьте повторные возвраты по SKU ' + item.sku,
      detail: 'Возвраты есть в обоих периодах. Показана сумма возвратов за текущий период, а не убыток.',
      ref: 'Сравнение по SKU ' + item.sku + ' · ' + shop.periods.join(' → '),
    })
  }
  return result
}
