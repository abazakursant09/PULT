import { totals } from './totals236'
import type { ProfitPeriod, ProfitSku, PulseLine, PulseShop } from './types'

function check(ok: boolean): void {
  if (!ok) throw new Error('Неверные итоги по магазину.')
}

function rejects(shop: PulseShop): void {
  try {
    totals(shop)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка расчёта.')
}

function line(key: string, before = 20, after = 30): PulseLine {
  return { key, before, after, title: key, ref: 'Источник ' + key, times: 1, basis: [], points: [] }
}
const shop: PulseShop = {
  id: '1', label: 'Пример', market: 'ozon', revision: 'v1', periods: ['А', 'Б'],
  count: 2, suggestions: {}, lines: [line('delivery'), line('ads:a'), line('ads:b'), line('other')],
}
const a: ProfitPeriod = { sales: 500, refunds: -30, fee: 10, delivery: 7, ads: 5, other: 4,
  qty: 1, previous: 0, current: 0 }
const b = { ...a, sales: 400, refunds: -80, fee: 11, delivery: 8, ads: 9, other: 6 }
const gross: ProfitSku = { sku: '01', unit: 'шт', net: false, pair: [a, b] }
const net: ProfitSku = { ...gross, sku: '02', net: true }
const metrics = totals({ ...shop, profitBasis: [gross, net] })
check(metrics.length === 6)
for (const [key, before, after] of [
  ['sales', 1000, 800], ['returns', 60, 160], ['fee', 10, 11],
  ['delivery', 14, 16], ['ads', 10, 18], ['other', 8, 12],
] as const) {
  const metric = metrics.find(m => m.key === key)
  check(metric?.before === before && metric.after === after && !!metric.ref &&
    metric.direction === (key === 'sales' ? 'down' : 'up'))
}
check(!totals({ ...shop, profitBasis: [net] }).some(m => m.key === 'fee'))
const fallback = totals(shop)
check(fallback.length === 2 && fallback.find(m => m.key === 'delivery')?.before === 20)
check(fallback.find(m => m.key === 'ads')?.after === 60)
check(totals({ ...shop, profitBasis: [], lines: [...shop.lines, line('ads:net', 5, 6)] })
  .find(m => m.key === 'ads')?.after === 6)
check(totals({ ...shop, lines: [line('sales'), line('fee')] }).length === 0)
rejects({ ...shop, lines: [line('delivery'), line('delivery')] })
rejects({ ...shop, lines: [line('ads:a', Number.MAX_SAFE_INTEGER), line('ads:b')] })
for (const sales of [0.5, NaN, Number.MAX_SAFE_INTEGER]) {
  rejects({ ...shop, profitBasis: [{ ...gross, pair: [{ ...a, sales }, b] }, net] })
}
