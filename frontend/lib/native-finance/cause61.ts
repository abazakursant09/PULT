import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { PulseShop } from './types'

type Source = { sku: string; title: string; detail: string; status: string }
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0

// These are report excerpts, not additional charges. Never sum overlapping cards.
function excerpt(shop: PulseShop, delivery: boolean, sku?: string): string {
  const records = (shop as PulseShop & { source350?: Source[] }).source350
  if (!Array.isArray(records)) return ''
  const found = new Map<string, string>()
  const blocked = new Set<string>()
  for (const r of records) {
    if (!r?.sku?.trim() || (sku && r.sku !== sku) || typeof r.detail !== 'string') continue
    if (/конфликт|расхождение/i.test(r.title)) blocked.add(r.sku)
    const partial = delivery && r.status === 'check' && r.title === 'Неполная сверка услуг ЯМ'
    if (r.status !== 'fact' && !partial) continue
    const period = r.detail.match(/^(\d{4}-\d\d(?:-\d\d\/\d{4}-\d\d-\d\d)?)/)?.[1]
    if (period && shop.periods[1] && !shop.periods[1].startsWith(period)) continue
    const text = delivery
      ? r.detail.match(/Логистика [^.\n]*→[^.\n]*\. Число списаний \d+ → \d+:[^.\n]*\. Средняя стоимость [^.\n]*→[^.\n]*\./i)?.[0]
      : r.detail.match(/(?:Число|Количество) (?:кликов|показов|переходов) \d+ → \d+[^.\n]*\. Средняя стоимость [^.\n]*→[^.\n]*\./i)?.[0]
    const directions = delivery && r.detail.match(/(?:Доставка: прямая|Прямая доставка:?) [\d\s]+,\d{2}\s*₽[,;.]\s*(?:обратная(?: доставка)?:?) [\d\s]+,\d{2}\s*₽/i)?.[0]
    const evidence = (!partial && text) || (directions ? directions + '. Это состав расходов, не объяснение изменения.' : '')
    if (!evidence) continue
    if (found.has(r.sku) && found.get(r.sku) !== evidence) blocked.add(r.sku)
    found.set(r.sku, evidence)
  }
  for (const [id, detail] of found) {
    if (!blocked.has(id)) return `Только SKU ${id}, не весь магазин. ${detail}`
  }
  return ''
}

export function cause61(shop: PulseShop, key: string): string {
  const delivery = key === 'delivery'
  if (!delivery && !key.startsWith('ads:')) return ''
  const lines = shop.lines.filter(l => l.key === key)
  const line = lines[0]
  const specific = !delivery && key !== 'ads:net'
  const sku = specific && line?.basis?.[0] !== 'matched' ? line?.basis?.[1] : null
  const unknown = delivery
    ? 'Нельзя установить, как изменились число доставок и тариф. Нужны операции по направлениям за оба периода.'
    : 'Нельзя установить влияние числа кликов и цены клика. Нужны списания и количество кликов по одной кампании за оба периода.'
  if (lines.length > 1 || (specific && (typeof sku !== 'string' || !sku.trim()))) return unknown
  const id = typeof sku === 'string' ? sku : undefined
  const proof = specific ? '' : excerpt(shop, delivery, id)
  if (proof) return proof + (proof.includes('состав расходов') ? ' ' + unknown :
    ' Изменение средней стоимости не доказывает изменение тарифа.')

  // Sold units are a denominator for costs, never shipment or click counts.
  const basis = shop.profitBasis ?? []
  const seen = new Set<string>()
  const blocked = new Set(shop.partial?.rows.map(r => r.sku))
  for (const item of basis) {
    if (seen.has(item.sku)) blocked.add(item.sku)
    seen.add(item.sku)
  }
  let best: { sku: string; a: bigint; b: bigint; x: bigint; y: bigint } | undefined
  for (const item of basis) {
    if (!item.sku.trim() || blocked.has(item.sku) || (id && item.sku !== id) ||
        item.direct || item.pair?.length !== 2) continue
    const [a, b] = item.pair
    if (![a, b].every(p => p && valid(p.qty) && p.qty > 0 && p.refunds === 0 &&
        p.previous === 0 && p.current === 0 && valid(delivery ? p.delivery : p.ads))) continue
    const x = delivery ? a.delivery : a.ads
    const y = delivery ? b.delivery : b.ads
    if (x === y || (specific && (line.before !== x || line.after !== y)) ||
        (line && Math.sign(line.after - line.before) !== Math.sign(y - x))) continue
    if (!best || Math.abs(y - x) > Math.abs(Number(best.y - best.x))) {
      best = { sku: item.sku, a: BigInt(a.qty), b: BigInt(b.qty), x: BigInt(x), y: BigInt(y) }
    }
  }
  if (!best) return unknown
  const { a, b, x, y } = best
  const volume = round(x * (b - a), a)
  return `Только SKU ${best.sku}, не весь магазин. Расход: ${rub(x)} → ${rub(y)}. ` +
    `Продано ${a} → ${b} ед.: при прежнем расходе на единицу изменение ${rub(volume, true)}. ` +
    `Средний расход на проданную единицу ${rub(round(x, a))} → ${rub(round(y, b))}: ${rub(y - x - volume, true)}. ` + unknown
}
