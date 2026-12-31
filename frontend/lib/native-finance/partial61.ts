import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { PulseLine, PulseShop } from './types'
import type { Context, Insight } from './types250'

function complete(line: PulseLine, period: string): boolean {
  const last = line.points?.[0]
  return typeof line.ref === 'string' && !!line.ref.trim() &&
    Number.isSafeInteger(line.before) && line.before >= 0 &&
    Number.isSafeInteger(line.after) && line.after >= 0 &&
    (!last || (last.period === period && last.before === line.before && last.after === line.after))
}

function windowLabel(shop: PulseShop, delivery: PulseLine, ads: PulseLine): string | null {
  try {
    const { beforeDays, afterDays } = normalize(shop.periods, [])
    const span = (line: PulseLine, days: number) =>
      line.basis?.[0] === 'matched' ? line.basis[1] : days
    const days = span(delivery, beforeDays)
    if (typeof days !== 'number' || !Number.isSafeInteger(days) || days < 1 ||
        days > Math.min(beforeDays, afterDays) ||
        [delivery, ads].some(l => span(l, beforeDays) !== days || span(l, afterDays) !== days)) return null
    const range = shop.periods.join(' → ')
    return days === beforeDays && days === afterDays ? range : range + ' · первые ' + days + ' дн. каждого периода'
  } catch {
    return null
  }
}

export function partial61(ctx: Context): Insight[] {
  const result: Insight[] = []
  const counts = new Map<string, number>()
  for (const shop of ctx.shops) counts.set(shop.id, (counts.get(shop.id) ?? 0) + 1)
  for (const shop of ctx.shops) {
    const count = counts.get(shop.id)
    if (!count) continue
    counts.delete(shop.id)
    const base = { group: 'Разбор', store: shop.id, title: 'Доставка и реклама вместе' }
    const hold = (detail: string, action: string) =>
      result.push({ ...base, status: 'hold', amount: null, detail, action })
    if (count !== 1 || !shop.id.trim()) {
      hold('Магазин не определён однозначно.', 'Сверьте идентификаторы магазинов.')
      continue
    }
    // Detail lines may be truncated. Never reconstruct a total or add them to net spend.
    const delivery = shop.lines.filter(l => l.key === 'delivery')
    const ads = shop.lines.filter(l => l.key === 'ads:net')
    const gaps = [delivery, ads].flatMap((lines, i) =>
      lines.length === 1 && complete(lines[0], shop.periods[1]) ? [] : [i ? 'реклама' : 'доставка'])
    if (gaps.length) {
      hold('Нет однозначного итога за оба периода: ' + gaps.join(', ') + '.',
        'Сверьте строки отчёта и итог рекламы после зачислений. Пропуск не равен нулю.')
      continue
    }
    const d = delivery[0], a = ads[0]
    const label = windowLabel(shop, d, a)
    if (!label) {
      hold('Периоды или длительность расчёта не совпадают.',
        'Сверьте даты доставки и рекламы: нужны одинаковые окна без пересечения периодов.')
      continue
    }
    const before = BigInt(d.before) + BigInt(a.before)
    const after = BigInt(d.after) + BigInt(a.after)
    const amount = after - before
    result.push({ ...base, status: 'fact', amount,
      detail: label + '. Расходы: ' + rub(before) + ' → ' + rub(after) +
        ', изменение ' + rub(amount, true) + '. Доставка: ' + rub(BigInt(d.before)) + ' → ' +
        rub(BigInt(d.after)) + ', реклама: ' + rub(BigInt(a.before)) + ' → ' + rub(BigInt(a.after)) +
        '. Только две статьи, не прибыль.',
      action: 'Сверьте доставку (' + d.ref + ') и рекламу (' + a.ref + '). Для расчёта вклада нужны продажи, прочие расходы и себестоимость.' })
  }
  return result
}
