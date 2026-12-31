import type { PulseShop } from './types'
import type { Metric236 } from './types236'

const labels = {
  sales: 'Продажи', returns: 'Возвраты', fee: 'Комиссия',
  delivery: 'Логистика', ads: 'Реклама', other: 'Прочие расходы',
}
type Key = keyof typeof labels

function safe(value: number): number {
  if (!Number.isSafeInteger(value)) throw new Error('Сумма в копейках выходит за пределы точного расчёта.')
  return value
}

export function totals(shop: PulseShop): Metric236[] {
  const basis = shop.profitBasis
  if (basis?.length) {
    const result: Metric236[] = []
    for (const key of Object.keys(labels) as Key[]) {
      const field = key === 'returns' ? 'refunds' : key
      let before = 0, after = 0, count = 0
      for (const item of basis) {
        if (key === 'fee' && item.net) continue
        const [previous, current] = item.pair
        const a = safe(previous[field]), b = safe(current[field])
        before = safe(before + (key === 'returns' ? Math.abs(a) : a))
        after = safe(after + (key === 'returns' ? Math.abs(b) : b))
        count++
      }
      if (count) result.push({
        key, label: labels[key], before, after, direction: key === 'sales' ? 'down' : 'up',
        ref: 'Сравнение по SKU: ' + count + ' · ' + shop.periods.join(' → '),
      })
    }
    return result
  }

  // owner_pulse.extract emits one delivery total and either net ads or ad details.
  const result: Metric236[] = []
  const net = shop.lines.some(line => line.key === 'ads:net')
  for (const key of ['delivery', 'ads'] as const) {
    const seen = new Set<string>()
    const refs = new Set<string>()
    let before = 0, after = 0
    for (const line of shop.lines) {
      const matches = key === 'delivery' ? line.key === 'delivery'
        : net ? line.key === 'ads:net' : /^ads:.+/.test(line.key)
      if (!matches) continue
      if (seen.has(line.key)) throw new Error('Повтор строки расходов: ' + line.key)
      seen.add(line.key)
      if (safe(line.before) < 0 || safe(line.after) < 0) throw new Error('Проверьте знак суммы расходов.')
      before = safe(before + line.before)
      after = safe(after + line.after)
      refs.add(line.ref)
    }
    if (seen.size) result.push({ key, label: labels[key], before, after, direction: 'up',
      ref: [...refs].join('; ') })
  }
  return result
}
