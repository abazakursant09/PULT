import { change346 } from './change346'
import type { Context, Insight } from './types250'

export function owner63(ctx: Context): Insight[] {
  // change346 выдаёт сверенный итог или отказ перед детализацией каждого магазина.
  const seen = new Set<string>()
  const result: Insight[] = []
  for (const card of change346(ctx)) {
    if (card.store === undefined || seen.has(card.store)) continue
    seen.add(card.store)
    if (card.status === 'hold') {
      result.push(card)
      continue
    }
    result.push({ ...card, title: 'Вклад магазина: изменение за период',
      action: 'Сверьте выкупы и расходы по SKU. Рост и снижение уже учтены в итоге.' })
  }
  return result
}
