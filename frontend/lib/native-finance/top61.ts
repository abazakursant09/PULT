import { roundDriverDivision } from './money'
import { normalize } from './normalize237'
import type { PulseShop } from './types'

type Change = {
  store: string; key: string; title: string; before: bigint; after: bigint
  delta: bigint; ref: string; period: string
}

function counts(rows: string[]) {
  const result = new Map<string, number>()
  for (const key of rows) result.set(key, (result.get(key) ?? 0) + 1)
  return result
}

export function top61(shops: PulseShop[]): Change[] {
  const stores = counts(shops.map(s => s.id))
  const changes: Change[] = []
  for (const shop of shops) {
    if (!shop.id?.trim() || stores.get(shop.id) !== 1) continue
    let days
    try {
      days = normalize(shop.periods, [])
    } catch {
      continue
    }
    const keys = counts(shop.lines.map(l => l.key))
    for (const { key, title, ref, before: raw, after: current, basis } of shop.lines) {
      if (key !== 'delivery' && (keys.has('ads:net') ? key !== 'ads:net' : !/^ads:\S/.test(key))) continue
      if (keys.get(key) !== 1 || !title?.trim() || !ref?.trim() ||
          ![raw, current].every(n => Number.isSafeInteger(n) && n >= 0)) continue
      let before = BigInt(raw)
      const after = BigInt(current)
      let period = shop.periods.join(' → ')
      if (basis?.[0] === 'matched') {
        const length = basis[1]
        if (typeof length !== 'number' || !Number.isSafeInteger(length) ||
            length < 1 || length > Math.min(days.beforeDays, days.afterDays)) continue
        period += ' · первые ' + length + ' дн. каждого периода'
      } else if (days.beforeDays !== days.afterDays) {
        before = roundDriverDivision(before * BigInt(days.afterDays), BigInt(days.beforeDays))
        period += ' · пересчёт первого периода на ' + days.afterDays + ' дн.'
      }
      const delta = after - before
      if (delta !== 0n) changes.push({ store: shop.id, key, title, before, after, delta, ref, period })
    }
  }
  // Increases first, then reductions by magnitude. Keep the expense sign.
  return changes.sort((a, b) => {
    if (a.delta !== b.delta) {
      if (a.delta < 0n && b.delta < 0n) return a.delta < b.delta ? -1 : 1
      return a.delta > b.delta ? -1 : 1
    }
    if (a.store !== b.store) return a.store < b.store ? -1 : 1
    return a.key < b.key ? -1 : a.key > b.key ? 1 : 0
  }).slice(0, 5)
}
