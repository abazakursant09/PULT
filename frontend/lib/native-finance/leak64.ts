import { charges461 } from './charges461'
import { history } from './history237'
import { formatDriverMoney as rub, skuMoneyCents } from './money'
import { normalize } from './normalize237'
import type { PulseShop, SkuDiscountEffect } from './types'
import type { Context, Insight } from './types250'

function inspect(shop: PulseShop & { skuDiscountEffect?: SkuDiscountEffect[] }): Insight[] {
  const result: Insight[] = []
  const emit = (title: string, detail: string, action: string, amount: bigint | null = null, sku?: string) =>
    result.push({ group: 'Разбор', store: shop.id, sku, title, detail, action, amount,
      status: amount === null ? 'hold' : 'check' })

  // Discounts are separate controls, not another expense to add to the shop total.
  const controls = new Map<string, SkuDiscountEffect['parts']>()
  for (const d of shop.skuDiscountEffect ?? []) {
    if (d.status !== 'verified' || !d.sku?.trim() || !shop.periods.includes(d.period) || !Array.isArray(d.parts)) continue
    for (const part of d.parts) {
      const key = JSON.stringify([d.sku, d.period, part.key])
      const parts = controls.get(key) ?? []
      parts.push(part)
      controls.set(key, parts)
    }
  }
  for (const [key, parts] of controls) {
    const [sku, period] = JSON.parse(key) as [string, string]
    const p = parts[0]
    const ref = p.refs?.find(r => r.trim())
    const gross = skuMoneyCents(p.accrued), reversal = skuMoneyCents(p.reversed), net = skuMoneyCents(p.net)
    if (parts.length !== 1 || !ref || gross === null || reversal === null || net === null) {
      emit('Сторно не сверено', `${period} · ${p.label}: повтор или неполная строка.`,
        'Проверьте начисление и связанное сторно по номеру операции.', null, sku)
      continue
    }
    const reversed = reversal < 0n ? -reversal : reversal
    const gap = net - (gross - reversed)
    if (gap) emit('Расхождение после сторно',
      `${period} · ${p.label}: ${rub(gross)} − ${rub(reversed)} = ${rub(gross - reversed)}, в отчёте ${rub(net)}. Разница ${rub(gap, true)}. ${ref}`,
      'Сверьте знак и связь корректировки с начислением. Не вычитайте сторно повторно.', gap, sku)
  }

  // Read compact signed accruals independently, without substituting the control line itself.
  const saved = history({ ...shop, profitBasis: null, lines: [] })
  const items = shop.profitBasis ?? []
  const complete = items.length && !shop.partial && new Set(items.map(i => i.sku)).size === items.length &&
    items.every(i => i.sku.trim() && !i.direct && i.pair?.length === 2)
  for (const [key, field, title] of [['delivery', 'delivery', 'Доставка'], ['ads:net', 'ads', 'Реклама']] as const) {
    const lines = shop.lines.filter(l => l.key === key)
    if (!lines.length) continue
    const line = lines[0]
    const action = 'Сверьте состав строк, период и сторно. Разница не доказывает переплату.'
    if (lines.length !== 1 || !line.ref?.trim() || ![line.before, line.after].every(Number.isSafeInteger)) {
      emit(title + ': нет единого итога', 'Повтор, нет суммы или ссылки на отчёт.', action)
      continue
    }
    const compact = saved.find(m => m.key === field)
    const point = line.points?.[0]
    for (const i of [0, 1] as const) {
      const period = shop.periods[i]
      if (!period) continue
      const side = i ? 'after' : 'before'
      const total = BigInt(line[side])
      const discrepancies: string[] = []
      const gaps = new Set<bigint>()
      const compare = (label: string, value: bigint) => {
        if (total === value) return
        gaps.add(total - value)
        discrepancies.push(`${label}: ${rub(value)}, разница ${rub(total - value, true)}`)
      }
      if (point?.period === shop.periods[1] && Number.isSafeInteger(point[side])) {
        compare('история', BigInt(point[side]))
      }
      if (fullPeriod(shop, i, line.basis)) {
        if (compact) compare('начисления Ozon', BigInt(compact[side]))
        if (complete && items.every(item => Number.isSafeInteger(item.pair[i]?.[field]))) {
          compare('по SKU', items.reduce((s, item) => s + BigInt(item.pair[i][field]), 0n))
        }
      }
      if (gaps.size) emit(title + ': расхождение с детализацией',
        `${period}: итог ${rub(total)}; ${discrepancies.join('; ')}. ${line.ref}`,
        action, gaps.size === 1 ? [...gaps][0] : null)
    }
  }
  return result
}

function fullPeriod(shop: PulseShop, i: number, basis: PulseShop['lines'][number]['basis']): boolean {
  try {
    const days = normalize(shop.periods, [])
    return basis?.[0] !== 'matched' || basis[1] === (i ? days.afterDays : days.beforeDays)
  } catch { return false }
}

export function leak64(ctx: Context): Insight[] {
  const stores = new Map<string, PulseShop>()
  const repeated = new Set<string>()
  for (const shop of ctx.shops) {
    if (stores.has(shop.id)) repeated.add(shop.id)
    stores.set(shop.id, shop)
  }
  const result: Insight[] = []
  for (const [store, shop] of stores) {
    if (!store.trim() || repeated.has(store)) {
      result.push({ group: 'Разбор', store, title: 'Магазин не определён', status: 'hold', amount: null,
        detail: 'Нет уникального кода магазина.', action: 'Разделите отчёты магазинов.' })
    } else result.push(...inspect(shop))
  }
  // References identify candidates for review, not proven excess charges.
  for (const { referenceCents: _, ...signal } of charges461(ctx)) result.push(signal)
  return result
}
