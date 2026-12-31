import { formatDriverMoney as rub } from './money'
import type { PulseLine, PulseShop } from './types'
import type { Context, Insight } from './types250'

const day = 86_400_000

function range(period: string, length?: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}\/\d{4}-\d{2}-\d{2}$/.test(period)) return null
  const [start, end] = period.split('/')
  const from = Date.parse(start), to = Date.parse(end)
  if (!(from <= to) || new Date(from).toISOString().slice(0, 10) !== start ||
      new Date(to).toISOString().slice(0, 10) !== end) return null
  if (length === undefined) return period
  if (!Number.isSafeInteger(length) || length < 1 || length > (to - from) / day + 1) return null
  return start + '/' + new Date(from + (length - 1) * day).toISOString().slice(0, 10)
}

function current(shop: PulseShop, line: PulseLine): string | null {
  const [prior, latest] = shop.periods
  const point = line.points?.[0]
  if (!line.ref?.trim() || !Number.isSafeInteger(line.after) || line.after < 0 ||
      (point && (point.period !== latest || point.after !== line.after || point.before !== line.before))) return null
  if (line.basis?.[0] !== 'matched') return range(latest)
  const days = line.basis[1]
  if (typeof days !== 'number' || !range(prior, days)) return null
  return range(latest, days)
}

export function native64(ctx: Context): Insight[] {
  const result: Insight[] = []
  const stores = new Map<string, number>()
  for (const s of ctx.shops) stores.set(s.id, (stores.get(s.id) ?? 0) + 1)
  for (const shop of ctx.shops) {
    if (!shop.id.trim() || stores.get(shop.id) !== 1) continue
    const scope = { group: 'Разбор', store: shop.id }
    const lines = new Map<string, PulseLine | null>()
    for (const line of shop.lines) {
      if (line.key === 'delivery' || /^ads:\S/.test(line.key)) {
        lines.set(line.key, lines.has(line.key) ? null : line)
      }
    }
    // The preview may truncate detail rows. Never reconstruct an advertising total.
    const ads = lines.has('ads:net') ? ['ads:net'] : [...lines.keys()].filter(k => k !== 'delivery')
    for (const key of ['delivery', ...(ads.length ? ads : ['ads:net'])]) {
      const line = lines.get(key)
      const delivery = key === 'delivery', detail = !delivery && key !== 'ads:net'
      const title = delivery ? 'Доставка' : detail && line?.title?.trim() ? 'Реклама · ' + line.title : 'Реклама'
      const period = line && current(shop, line)
      if (!line || !period || (detail && !line.title?.trim())) {
        result.push({ ...scope, title, status: 'hold', amount: null,
          detail: 'Нет однозначной суммы с датами и ссылкой. Это не нулевой расход.',
          action: 'Сверьте период, повторы и строки расходов в отчёте магазина.' })
        continue
      }
      const amount = BigInt(line.after)
      const sku = detail && line.basis?.[0] !== 'matched' ? line.basis?.[1] : null
      result.push({ ...scope, title, status: 'fact', amount,
        ...(typeof sku === 'string' && sku.trim() ? { sku } : {}),
        detail: period + ': ' + rub(amount) + (detail ? ' по отдельной статье' : delivery ? '' : ' после зачислений') +
          '. Источник: ' + line.ref,
        action: delivery ? 'Сверьте прямую и обратную доставку по строкам отчёта.' :
          detail ? 'Сверьте статью с итогом рекламы. Это не весь расход магазина.' :
            'Не прибавляйте к итогу отдельные рекламные списания.' })
    }
  }
  return result
}
