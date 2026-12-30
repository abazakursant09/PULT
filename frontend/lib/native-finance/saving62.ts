import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Context, Entry, Insight } from './types250'

const categories = [['delivery', 'Доставка'], ['ads', 'Реклама']] as const

function estimate({ shop, row }: Entry, duplicate: boolean): Insight {
  const { item } = row
  const scope = { group: 'Разбор', store: shop.id, sku: item.sku }
  const hold = (detail: string): Insight => ({
    ...scope, title: 'Экономия не оценена', status: 'hold', amount: null, detail,
    action: 'Сверьте продажи и расходы одного SKU за два периода без возвратов.',
  })
  if (duplicate || !item.sku.trim() || !item.unit.trim() || !row.ready || item.direct ||
      item.pair?.length !== 2) return hold('Нет однозначной пары данных по товару.')
  for (const p of item.pair) {
    if (!p || !Number.isSafeInteger(p.qty) || p.qty <= 0 || !Number.isSafeInteger(p.sales) ||
        p.sales <= 0 || p.current !== 0 || p.previous !== 0 || p.refunds !== 0) {
      return hold('Нет сопоставимого объёма продаж или есть возвраты.')
    }
  }
  const [old, now] = item.pair
  let amount = 0n
  let biggest = 0n
  let action = 'По сопоставимым статьям резерва нет. Не сокращайте расходы только из-за роста общей суммы.'
  const parts: string[] = []
  const skipped: string[] = []
  for (const [key, label] of categories) {
    const a = old[key], b = now[key]
    // A missing or zero historical rate is not evidence of a free service.
    if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b) || a <= 0 || b < 0) {
      skipped.push(label.toLowerCase())
      continue
    }
    const target = round(BigInt(a) * BigInt(now.qty), BigInt(old.qty))
    const current = BigInt(b)
    const saving = current > target ? current - target : 0n
    amount += saving
    if (saving > biggest) {
      biggest = saving
      action = key === 'delivery'
        ? 'Сверьте маршрут и число отправлений. При том же объёме продаж цель по доставке — не выше ' + rub(target) + '. Проверьте, не выросли ли возвраты.'
        : 'Сравните кампании по связанным выкупам. Цель по рекламе — не выше ' + rub(target) + ' при том же объёме продаж. Не отключайте кампанию без проверки выкупов.'
    }
    parts.push(`${label}: сейчас ${rub(current)}, по прежней ставке на проданную единицу ${rub(target)}, резерв ${rub(saving)}.`)
  }
  if (!parts.length) return hold('Нет подтверждённой базы для сравнения доставки или рекламы.')
  const excluded = skipped.length ? ` Не учтено: ${skipped.join(', ')} — нет сопоставимой базы.` : ''
  return {
    ...scope, title: 'Сценарий экономии по SKU', status: 'model', amount,
    detail: `Объём продаж: ${now.qty} (единица: ${item.unit}). Возможная экономия — до ${rub(amount)}. ${parts.join(' ')}${excluded}`,
    action,
  }
}

export function saving62(ctx: Context): Insight[] {
  const entries = new Map<string, Entry>()
  const blocked = new Set<string>()
  const key = (market: string, store: string, sku: string) => JSON.stringify([market, store, sku])
  for (const shop of ctx.shops) {
    for (const r of shop.partial?.rows ?? []) blocked.add(key(shop.market, shop.id, r.sku))
  }
  for (const entry of ctx.entries) {
    const { shop, row } = entry
    const id = key(shop.market, shop.id, row.item.sku)
    if (entries.has(id)) blocked.add(id)
    entries.set(id, entry)
  }
  return Array.from(entries, ([id, entry]) => estimate(entry, blocked.has(id)))
}
