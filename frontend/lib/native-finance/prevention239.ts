import { back } from './back238'
import { formatDriverMoney } from './money'
import type { PulseShop } from './types'
import type { Choice } from './types239'

type Case = {
  sku: string | null
  order: string | null
  ref: string
  status: 'open' | 'review' | 'hold' | 'closed'
  outstanding: number | null
}

export function prevention(shop: PulseShop, sku: string): Choice | null {
  const items = (shop as PulseShop & { returns219?: { items: Case[] } }).returns219?.items
  if (!sku?.trim() || !items?.length) return null
  const finding = back(shop, []).find(f => f.sku === sku && f.level === 'confirmed')
  if (!finding) return null

  // Recover the denominator from evidence, never from the finding's display text.
  const owners = new Map<string, string>()
  const cases = new Map<string, Case | null>()
  for (const item of items) {
    const product = item.sku?.trim(), order = item.order?.trim(), ref = item.ref?.trim()
    if (!product || !order || !ref) continue
    const owner = JSON.stringify([product, order])
    owners.set(ref, owners.has(ref) && owners.get(ref) !== owner ? '' : owner)
    if (product !== sku) continue
    const prior = cases.get(order)
    if (prior === undefined) cases.set(order, item)
    else if (prior && (prior.status !== item.status || prior.outstanding !== item.outstanding)) {
      cases.set(order, null)
    }
  }

  let total = 0n, count = 0n
  for (const [order, item] of cases) {
    if (item?.status !== 'open' || item.outstanding === null || !Number.isSafeInteger(item.outstanding) ||
        item.outstanding <= 0 || owners.get(item.ref.trim()) !== JSON.stringify([sku, order])) continue
    total += BigInt(item.outstanding)
    count++
  }
  if (count < 2n || total !== BigInt(finding.amount)) return null
  // Keep the guarded division outside the accumulator scope: static tracing
  // may evaluate the initial values without running the loop above.
  const gain = averageOutstanding(total, count)
  return {
    kind: 'returns', gain, target: null,
    title: 'Проверьте причины возвратов по SKU ' + sku,
    detail: 'Если предотвратить один возврат покупателя, верхняя оценка эффекта до затрат — ' +
      formatDriverMoney(gain) + '. Это средний непокрытый остаток по открытым заказам (' +
      count + '), а не поступление денег или компенсация.',
  }
}

function averageOutstanding(sum: bigint, orders: bigint) {
  if (orders < 2n) throw new RangeError('Недостаточно заказов для сравнения')
  return sum / orders
}
