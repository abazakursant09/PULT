import { economics451 } from './economics451'
import { formatDriverMoney as rub } from './money'
import type { ProfitSku } from './types'
import type { Context, Insight } from './types250'

const key = (store: string, sku: string) => JSON.stringify([store, sku])

function breakdown(item: ProfitSku, contribution?: bigint) {
  const p = item.pair[1]
  const costs: [string, bigint, string][] = [
    ['Возвраты', -BigInt(p.refunds), 'свяжите возвраты с заказами'],
    ['Комиссия', BigInt(p.fee), 'проверьте ставку и базу комиссии'],
    ['Доставка', BigInt(p.delivery), 'сверьте тариф и обратные отправления'],
    ['Реклама', BigInt(p.ads), 'сверьте списания по кампаниям и выкупы'],
    ['Прочие расходы', BigInt(p.other), 'проверьте удержания и сторно по актам'],
  ]
  const sales = BigInt(p.sales)
  const balance = costs.reduce((sum, [, expense]) => sum - expense, sales)
  // Only infer net cost of goods after economics451 reconciles both periods' returns.
  if (contribution !== undefined) {
    costs.push(['Себестоимость с учётом возвратов', balance - contribution, 'проверьте закупочную цену и число выкупленных единиц'])
  }
  const main = costs.reduce((a, b) => b[1] > a[1] ? b : a)
  const detail = costs.filter(([, n]) => n !== 0n).map(([name, n]) => name + ' ' + rub(n)).join('; ')
  return { balance, detail: `${item.net ? 'Нетто-начисления' : 'Начисления'} ${rub(sales)}. ${detail}.`,
    action: `Сначала ${main[2]} (${rub(main[1])}).` }
}

export function deficit65(ctx: Context): Insight[] {
  const result: Insight[] = []
  const allowed = new Set(ctx.shops)
  const entries = new Map(ctx.entries.filter(e => allowed.has(e.shop)).map(e => [key(e.shop.id, e.row.item.sku), e]))
  for (const card of economics451(ctx)) {
    if (!card.store || !card.sku) continue
    const entry = entries.get(key(card.store, card.sku))
    if (!entry || entry.row.item.direct || entry.row.after >= 0n) continue
    if (card.status !== 'fact' || card.amount === null) {
      result.push({ ...card, status: 'hold', amount: null })
      continue
    }
    const parts = breakdown(entry.row.item, card.amount)
    result.push({ ...card, title: 'Отрицательный вклад SKU',
      detail: `${entry.shop.periods[1]}: вклад ${rub(card.amount)}. ${parts.detail}`,
      action: `${parts.action} До нуля не хватает ${rub(-card.amount)} за период.` })
  }

  // Direct accruals are available without cost entries. Do not mix the two bases.
  const stores = new Map<string, number>()
  for (const s of ctx.shops) stores.set(s.id, (stores.get(s.id) ?? 0) + 1)
  for (const shop of ctx.shops) {
    const items = shop.profitBasis ?? []
    const counts = new Map<string, number>()
    for (const item of items) counts.set(item.sku, (counts.get(item.sku) ?? 0) + 1)
    const partial = new Set(shop.partial?.rows.map(r => r.sku))
    for (const item of items) {
      if (item.direct !== true) continue
      const { sku } = item
      const p = item.pair?.[1]
      const scope = { store: shop.id, sku, group: 'Разбор' }
      if (!counts.has(sku)) continue
      const unique = counts.get(sku) === 1
      counts.delete(sku)
      if (!unique || !sku.trim() || !shop.id.trim() || stores.get(shop.id) !== 1 ||
          !shop.periods[1] || partial.has(sku) || !p || typeof item.net !== 'boolean' ||
          ![p.sales, p.refunds, p.fee, p.delivery, p.ads, p.other].every(Number.isSafeInteger) ||
          p.sales < 0 || p.refunds > 0 || (item.net && p.fee !== 0)) {
        result.push({ ...scope, title: 'Прямые начисления не сверены', status: 'hold', amount: null,
          detail: 'Нет однозначной суммы по товару за текущий период.',
          action: 'Сверьте повторы SKU, знаки корректировок и учёт комиссии.' })
        continue
      }
      const parts = breakdown(item)
      if (parts.balance >= 0n) continue
      result.push({ ...scope, title: 'Минус до себестоимости', status: 'check', amount: parts.balance,
        detail: `${shop.periods[1]}: остаток ${rub(parts.balance)}. ${parts.detail} Только прямые строки, не полный вклад.`,
        action: `${parts.action} Сверьте остальные начисления и добавьте себестоимость.` })
    }
  }
  return result
}
