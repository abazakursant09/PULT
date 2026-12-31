import type { PulseShop } from './types'
import type { Action236, Metric236 } from './types236'

export function audit(shop: PulseShop, metrics: Metric236[], field:'before'|'after'='after'): Action236[] {
  const basis = shop.profitBasis
  if (!basis?.length || shop.partial || shop.periods.length !== 2) return []
  const seen = new Set<string>()
  for (const item of basis) {
    if (!item.pair || item.pair.length !== 2 || !item.pair[0] || !item.pair[1] ||
        seen.has(item.sku)) return []
    seen.add(item.sku)
  }

  const actions: Action236[] = []
  for (const [key, source, title] of [
    ['delivery', 'delivery', 'Сверить расходы на доставку'],
    ['ads', 'ads:net', 'Сверить расходы на рекламу'],
  ] as const) {
    const paired = metrics.filter(metric => metric.key === key)
    const lines = shop.lines.filter(line => line.key === source)
    if (paired.length !== 1 || lines.length !== 1) continue
    const metric = paired[0], line = lines[0]
    const amount = Math.abs(metric[field] - line[field])
    if (![metric[field], line[field], amount].every(Number.isSafeInteger)) {
      throw new Error('Проверьте суммы сверки в целых копейках.')
    }
    if (!amount) continue
    const digits = String(amount).padStart(3, '0')
    const rubles = digits.slice(0, -2) + ',' + digits.slice(-2) + ' ₽'
    actions.push({
      id: 'audit237:' + shop.id + ':' + key + (field==='before'?':before':''),
      title, amount, priority: 2, tab: 5,
      detail: shop.label + ' · ' + shop.periods[field==='before'?0:1] + ': итог по SKU ' +
        (metric[field] > line[field] ? 'выше' : 'ниже') + ' суммы в отчёте на ' + rubles +
        '. Сверьте состав строк: ' + metric.ref + ' · ' + line.ref,
    })
  }
  return actions
}
