import type { Insight } from './types250'

export function excluded481(line: Insight): boolean {
  if (!line.action.trim() || !line.title.trim() || !line.detail.trim() ||
      line.group === 'Следующий шаг' || /черновик|черновая|черновое|черновой|draft|запрос не составлен/i.test(
        [line.group, line.title].join(' '))) return true
  // A signed reduction in spending is not a loss of contribution.
  if (line.status !== 'fact' || line.amount === null || line.amount >= 0n) return false
  const text = line.title + ' ' + line.detail
  if (/экономи[яиюей]|сэконом|сбережени/i.test(line.title)) return true
  if (/вклад|прибыл|убыт|потер|фактор снижения|дефицит/i.test(line.title)) return false
  return /расход|затрат|комисси|тариф|себестоимост|доставк|логистик|реклам|удержан/i.test(line.title) ||
    /экономи[яиюей]|сэконом|сбережени/i.test(line.detail) ||
    /(?:сни[жз]|сокра[тщ]|уменьш|упал|дешев)[^.]{0,40}(?:расход|затрат|комисси|тариф|стоимост|доставк|логистик|реклам|удержан)/i.test(text)
}

export function taskKey481(line: Insight): string {
  return JSON.stringify([line.store?.trim(), line.sku?.trim() || null, line.title.trim(),
    line.detail.trim(), line.action.trim()])
}

function priority(line: Insight): number {
  if (excluded481(line)) return 0
  if (line.status === 'fact' && line.amount !== null && line.amount < 0n) return 3
  if (line.status === 'check') return 2
  if (line.status === 'hold') return 1
  return 0
}

function compare(a: Insight, b: Insight): number {
  const rank = priority(b) - priority(a)
  if (rank) return rank
  const magnitude = (n: bigint | null) => n === null ? -1n : n < 0n ? -n : n
  const left = magnitude(a.amount), right = magnitude(b.amount)
  return left === right ? 0 : left > right ? -1 : 1
}

export function queue481(lines: Insight[]): Insight[] {
  const best = new Map<string, Insight>()
  for (const line of lines) {
    if (!priority(line)) continue
    const store = line.store?.trim() || null
    const sku = line.sku?.trim() || null
    // Only a complete store/SKU pair identifies a single product task.
    const key = store && sku ? JSON.stringify([store, sku]) : taskKey481(line)
    const previous = best.get(key)
    if (!previous || compare(line, previous) < 0) best.set(key, line)
  }
  return [...best.values()].sort(compare).slice(0, 5)
}
