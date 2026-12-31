import type { Item78, Offer78, Pick78 } from './plan78'
import type { Insight } from './types250'

const day = 86400000

function plus(date: string, days: bigint): string {
  const start = Date.parse(date)
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(start) ||
      new Date(start).toISOString().slice(0, 10) !== date || days < 0n ||
      days > BigInt((Date.UTC(9999, 11, 31) - start) / day))
    throw Error('Проверьте дату остатков и горизонт поставки.')
  return new Date(start + Number(days) * day).toISOString().slice(0, 10)
}

export function timing78(item: Item78, offer: Offer78): { order: string; arrival: string; late: number } {
  const { asOf, stock, incoming, safety, days, sales } = item
  const { production, transit, acceptance, delay } = offer
  if (![stock, incoming, safety, days, sales, production, transit, acceptance, delay]
      .every(n => Number.isSafeInteger(n) && n >= 0) || !days || !sales)
    throw Error('Для даты заказа нужны положительные продажи и срок наблюдения.')
  const free = BigInt(stock) + BigInt(incoming) - BigInt(safety)
  const cover = free > 0n ? free * BigInt(days) / BigInt(sales) : 0n
  const lead = BigInt(production) + BigInt(transit) + BigInt(acceptance) + BigInt(delay)
  const order = plus(asOf, cover > lead ? cover - lead : 0n)
  return { order, arrival: plus(order, lead), late: Number(lead > cover ? lead - cover : 0n) }
}

export function date78(items: Item78[], _budget: number, picks: Pick78[], store: string): Insight[] {
  const bySku = new Map(items.map(item => [item.sku, item]))
  const result: Insight[] = []
  for (const pick of picks) {
    const { sku, supplier } = pick
    const item = bySku.get(sku)
    if (!item || !item.sales || pick.qty <= 0) continue
    const matches = item.offers.filter(o => o.supplier === supplier)
    const offer = matches.length === 1 ? matches[0] : undefined
    const refs = [...new Set([...item.refs, ...(offer?.refs ?? []), ...pick.refs].map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const scope = { store, sku, group: 'Закупки', amount: null }
    try {
      if (!offer) throw Error('Нет однозначного предложения поставщика.')
      const { order, arrival, late } = timing78(item, offer)
      const made = plus(order, BigInt(offer.production))
      const delivered = plus(made, BigInt(offer.transit))
      const accepted = plus(delivered, BigInt(offer.acceptance))
      result.push({ ...scope, status: 'model', title: `${supplier} · заказать ${pick.qty} шт. ${order}`,
        detail: `Производство до ${made}, доставка ${delivered}, приёмка ${accepted}. ` +
          `С задержкой ${offer.delay} дн. товар доступен ${arrival}. ` +
          (late ? `Опоздание к границе резерва: ${late} дн.` : 'Успеваем до расходования резерва.') + source,
        action: late ? 'Уточните возможность ускорить поставку или разделить партию.' :
          'Подтвердите сроки поставки. Расчёт предполагает прежний темп продаж и поступление товара в пути.' })
    } catch {
      result.push({ ...scope, status: 'hold', title: 'Дата заказа не рассчитана',
        detail: supplier + ' · сроки не подтверждены.' + source,
        action: 'Сверьте предложение поставщика, дату остатков и сроки до приёмки.' })
    }
  }
  return result
}
