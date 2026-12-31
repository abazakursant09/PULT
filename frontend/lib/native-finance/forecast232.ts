import type { Input } from './types228'
import type { Fact } from './types231'

type Forecast = {
  product: string; supplier: string; article: string; qty: number
  current: number; next: number; effect: number; days: number
}

function positive(n: number): boolean {
  return Number.isSafeInteger(n) && n > 0
}

function median(values: number[]): number {
  values.sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return values.length % 2 ? values[mid] : (values[mid - 1] + values[mid]) / 2
}

function livePrice(input: Input, latest: Fact): number | null {
  const { supplier, article, product, unit, qty } = latest
  if (input.terms[supplier]?.enabled !== true) return null
  const eligible = input.needs.some(need =>
    need.product === product && need.unit === unit && positive(need.qty) && need.qty >= qty &&
    need.offers.some(o => o.supplier === supplier && o.article === article && o.confirmed === true &&
      positive(o.qty) && positive(o.available) && qty % o.qty === 0 && qty / o.qty <= o.available &&
      Number.isSafeInteger(o.defects) && o.defects >= 0 && o.defects < o.qty))
  if (!eligible) return null

  let tier = 0
  let price: number | null = null
  for (const rate of input.rates) {
    if (rate.supplier !== supplier || rate.article !== article || rate.unit !== unit) continue
    if (!positive(rate.minimum)) return null
    if (rate.minimum > qty || rate.minimum < tier) continue
    if (rate.minimum > tier) {
      tier = rate.minimum
      price = rate.price
    } else if (price !== rate.price) {
      price = null
    }
  }
  return price !== null && positive(price) ? price : null
}

export function forecast(facts: Fact[], input: Input): Forecast[] {
  const histories = new Map<string, Fact[]>()
  for (const fact of facts) {
    const identity = [fact.product, fact.supplier, fact.article, fact.unit]
    if (!identity.every(s => typeof s === 'string' && s.trim())) continue
    const key = JSON.stringify(identity)
    const history = histories.get(key)
    if (history) history.push(fact)
    else histories.set(key, [fact])
  }

  const result: Forecast[] = []
  series: for (const history of histories.values()) {
    if (history.length < 3) continue
    const byDay = new Map<number, Fact>()
    for (const fact of history) {
      const time = Date.parse(fact.date)
      if (!Number.isFinite(time) || new Date(time).toISOString().slice(0, 10) !== fact.date ||
          !positive(fact.qty) || !positive(fact.price)) continue series
      const previous = byDay.get(time)
      if (previous && (previous.price !== fact.price || previous.qty !== fact.qty)) continue series
      byDay.set(time, fact)
    }
    const dates = [...byDay.keys()].sort((a, b) => a - b)
    const latest = byDay.get(dates[dates.length - 1])!
    const { product, supplier, article, qty } = latest
    const comparable = dates.filter(day => byDay.get(day)!.qty === qty)
    if (comparable.length < 3) continue
    const current = livePrice(input, latest)
    if (current === null) continue

    const gaps: number[] = []
    const slopes: number[] = []
    for (let i = 1; i < comparable.length; i++) {
      const a = comparable[i - 1], b = comparable[i]
      const gap = (b - a) / 86_400_000
      gaps.push(gap)
      slopes.push((byDay.get(b)!.price - byDay.get(a)!.price) / gap)
    }
    const days = Math.round(median(gaps))
    const next = Math.round(latest.price + median(slopes) * days)
    if (!positive(next)) continue
    const effect = (next - current) * qty
    if (!Number.isSafeInteger(effect)) throw new Error('Эффект превышает предел точного расчёта в копейках.')
    result.push({ product, supplier, article, qty, current, next, effect, days })
  }
  return result
}
