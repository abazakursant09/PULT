import type { Item68 } from './input68'
import type { Insight } from './types250'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'

type Verified = Item68 & { net: bigint; qty: number }
const identified = (s: string | null) => typeof s === 'string' && !!s && s.trim() === s
const identity = (r: Item68) => JSON.stringify([r.market, r.store, r.sku, r.period])
const label = (r: Item68) => r.market + ' · ' + r.store + ' · SKU ' + r.sku

export function route68(rows: Item68[]): Insight[] {
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(identity(row), (counts.get(identity(row)) ?? 0) + 1)

  const groups = new Map<string, Verified[]>()
  for (const r of rows) {
    if (![r.group, r.market, r.store, r.sku, r.period].every(identified) ||
        counts.get(identity(r)) !== 1 || r.missing.length || typeof r.net !== 'bigint' ||
        r.qty === null || !Number.isSafeInteger(r.qty) || r.qty <= 0) continue
    const key = JSON.stringify([r.group, r.period])
    const group = groups.get(key) ?? []
    group.push({ ...r, net: r.net, qty: r.qty })
    groups.set(key, group)
  }

  const result: Insight[] = []
  for (const group of groups.values()) {
    for (let i = 0; i < group.length; i++) {
      const a = group[i]
      for (let j = i + 1; j < group.length; j++) {
        const b = group[j]
        if (a.market === b.market) continue
        const x = BigInt(a.qty), y = BigInt(b.qty)
        const delta = b.net * x - a.net * y
        const gap = round(delta < 0n ? -delta : delta, x * y)
        const [from, to] = delta < 0n ? [b, a] : [a, b]
        const detail = a.group + ' · ' + a.period + '. Вклад за единицу: ' +
          label(a) + ' — ' + rub(round(a.net, x)) + '; ' + label(b) + ' — ' + rub(round(b.net, y)) + '. '
        result.push({
          group: 'Разбор', store: from.store, sku: from.sku, status: 'fact', amount: gap,
          title: 'Вклад на единицу по площадкам',
          detail: detail + (delta === 0n ? 'Вклад одинаков.' : 'Разница ' +
            (gap === 0n ? 'менее копейки' : rub(gap)) + ' в пользу ' + to.market + '.'),
          action: !gap ? 'Нет разницы в целых копейках для решения о переносе.'
            : to.net <= 0n ? 'Оба направления без положительного вклада. Сначала проверьте цену и расходы.'
            : 'Рассмотрите перенос на ' + to.market + ' только при подтверждённом спросе, свободном остатке и затратах на перенос ниже разницы. Это не прогноз выгоды.',
        })
      }
    }
  }
  return result
}
