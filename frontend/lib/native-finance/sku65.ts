import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Insight } from './types250'

const fields = ['sales', 'refunds', 'fee', 'delivery', 'ads', 'other', 'qty', 'current', 'previous'] as const

function valid(item: ProfitSku): boolean {
  return !!item.unit?.trim() && typeof item.net === 'boolean' && item.pair?.length === 2 &&
    item.pair.every(p => p && fields.every(k => Number.isSafeInteger(p[k])) &&
      p.sales >= 0 && p.refunds <= 0 && p.qty >= 0 && p.current >= 0 && p.previous >= 0 &&
      (!item.net || p.fee === 0) && (!item.direct || (!item.net && p.sales > 0 && p.qty > 0 &&
        !p.refunds && !p.other && !p.current && !p.previous && p.fee >= 0 && p.delivery >= 0 && p.ads >= 0)))
}

function controls(shop: PulseShop, items: ProfitSku[]) {
  const refs: string[] = []
  const { beforeDays, afterDays } = normalize(shop.periods, [])
  for (const [key, field, name] of [['delivery', 'delivery', 'доставка'], ['ads:net', 'ads', 'реклама']] as const) {
    const lines = shop.lines.filter(l => l.key === key)
    if (!lines.length) continue
    const [line] = lines
    if (lines.length !== 1) return { error: 'Повтор итога: ' + name }
    if (line.basis?.[0] === 'matched' && (line.basis[1] !== beforeDays || line.basis[1] !== afterDays)) continue
    const ref = line.ref?.trim()
    for (const i of [0, 1] as const) {
      const total = i ? line.after : line.before
      if (!Number.isSafeInteger(total) || items.reduce((s, item) => s + BigInt(item.pair[i][field]), 0n) !== BigInt(total))
        return { error: 'Не сходится итог магазина: ' + name + ', ' + shop.periods[i] + (ref ? ' · ' + ref : '') }
    }
    refs.push(name + (ref ? ' · ' + ref : ''))
  }
  return { text: refs.length ? 'Сверено по магазину: ' + refs.join('; ') + '.' : 'Нет сопоставимых контрольных итогов магазина.' }
}

function report(shop: PulseShop): Insight[] {
  const base = { group: 'Разбор', store: shop.id }
  const hold = (sku: string, detail: string): Insight => ({ ...base, sku, status: 'hold', amount: null,
    title: 'Остаток по SKU не подтверждён', detail, action: 'Сверьте детализацию продаж и расходов по товару.' })
  const items = shop.profitBasis ?? []
  const partial = shop.partial?.rows ?? []
  const rows = partial.map(r => {
    const refs = (r as { refs?: string[] }).refs
    return hold(r.sku, `${shop.partial!.period}. ${r.realizationLabel}: ${r.realization}. Не хватает: ` +
      (r.missing.filter(Boolean).join('; ') || 'полной разбивки удержаний по SKU') +
      (Array.isArray(refs) && refs.length ? '. Источник: ' + refs.join('; ') : ''))
  })
  if (!items.length) return rows
  const seen = new Set<string>()
  let check: { error?: string; text?: string }
  try {
    for (const item of items) {
      const sku = item.sku.trim()
      if (!sku || seen.has(sku) || !valid(item)) throw new Error()
      seen.add(sku)
    }
    check = controls(shop, items)
  } catch {
    check = { error: 'Проверьте периоды, дубли SKU и суммы в строках отчёта.' }
  }
  for (const item of items) {
    const { sku, direct, net } = item
    if (check.error) {
      rows.push(hold(sku, check.error))
      continue
    }
    const p = item.pair[1]
    const money = (n: number) => rub(BigInt(n))
    const amount = BigInt(p.sales) + BigInt(p.refunds) - BigInt(p.fee) - BigInt(p.delivery) - BigInt(p.ads) - BigInt(p.other)
    rows.push({ ...base, sku, status: 'fact', amount, title: 'Остаток до себестоимости: ' + rub(amount),
      detail: `${shop.periods[1]} · SKU ${sku}. Продажи ${money(p.sales)}, ` +
        (net ? 'комиссия уже учтена' : direct&&!p.fee?'отдельных списаний комиссии нет в строках':'комиссия ' + money(p.fee)) +
        `, доставка ${money(p.delivery)}, ` + (direct&&!p.ads?'нет отдельных списаний рекламы. ':'реклама '+money(p.ads)+'. ') +
        (direct ? 'Только прямые начисления Ozon. Возвраты и общие расходы не подтверждены.'
          : `Возвраты ${money(p.refunds)}, прочие ${money(p.other)}.`) + ' Это не прибыль. ' + check.text,
      action: 'Сверьте начисления по SKU и добавьте себестоимость товара.' })
  }
  return rows
}

export function sku65(ctx: Context): Insight[] {
  return ctx.shops.flatMap(report)
}
