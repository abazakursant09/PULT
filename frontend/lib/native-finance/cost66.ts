import type { PulseShop } from './types'

type Disk = Pick<Storage, 'getItem' | 'setItem'>

function key66(shop: PulseShop, sku: string): string | null {
  const parts = [shop.costScope, shop.id, shop.market, sku]
  if (!parts.every(s => typeof s === 'string' && s.length > 0 && s.trim() === s)) return null
  return 'cost66:' + JSON.stringify(parts)
}

export function read66(disk: Disk, shop: PulseShop, sku: string): bigint | null {
  const key = key66(shop, sku)
  if (!key) return null
  try {
    const raw = disk.getItem(key)
    return raw !== null && /^[1-9][0-9]*$/.test(raw) ? BigInt(raw) : null
  } catch {
    return null
  }
}

export function write66(disk: Disk, shop: PulseShop, sku: string, value: bigint | null): void {
  const key = key66(shop, sku)
  if (!key) throw new Error('Не определены область хранения, магазин, площадка или SKU.')
  if (value !== null && (typeof value !== 'bigint' || value <= 0n)) {
    throw new Error('Цена за единицу должна быть положительной суммой в целых копейках.')
  }
  // The supplied storage interface has no removeItem. Overwrite the old price on reset.
  disk.setItem(key, value === null ? '' : value.toString())
}
