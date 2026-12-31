import { demand70 } from './demand70'
import type { Past70, Row70 } from './input70'

function past(period: string, qty: number, forecast: bigint | null = null): Past70 {
  return { period, qty, sales: 10000n, net: 1000n, ads: null, forecast }
}
const jan = past('2026-01-01/2026-01-31', 12, 1200n)
const feb = past('2026-02-01/2026-02-28', 90, 899n)
const row: Row70 = { market: 'ozon', store: 'А', sku: '001', period: '2026-03-01/2026-03-31',
  qty: 10, net: 900n, sales: 9000n, cost: 100n, ads: null, previous: 1000n, missing: [], past: [jan, feb] }
const [base] = demand70([row])
if (base.status !== 'model' || !base.title.includes('12 шт.') || !base.detail.includes('2026-04') ||
    !base.detail.includes('1,51 ₽') || base.amount !== null) throw Error('Медиана и независимая ошибка вклада')
const april = past('2024-04-01/2024-04-30', 7)
const second = past('2025-04-01/2025-04-30', 14)
const seasonal = { ...row, store: 'Б', past: [april, second, jan, feb] }
const results = demand70([row, seasonal])
if (results[1].store !== 'Б' || results[1].sku !== '001' || !results[1].title.includes('7 шт.') ||
    results[0].title !== base.title) throw Error('Сезонность целевого месяца отдельно по магазину')
const huge = { ...jan, forecast: 10n ** 25n }
if (demand70([{ ...row, past: [second, huge, feb] }])[0].title !== base.title)
  throw Error('Один сезон и денежная ошибка не меняют прогноз количества')
for (const history of [[feb], [jan, jan, feb], [jan, feb, past('2026-04-01/2026-04-30', 99)],
  [jan, { ...feb, qty: -1 }], [jan, { ...feb, period: '2026-02-01/2026-02-27' }]]) {
  const [held] = demand70([{ ...row, past: history }])
  if (held.status !== 'hold' || held.amount !== null) throw Error('Недостаточная или спорная история')
}
const week = { ...row, period: '2026-01-15/2026-01-21', qty: 0,
  past: [past('2026-01-01/2026-01-07', 0), past('2026-01-08/2026-01-14', 4, 0n)] }
const [zero] = demand70([week])
if (!zero.title.includes('0 шт.') || !zero.detail.includes('7 дн. с 2026-01-22') ||
    !zero.detail.includes('10,00 ₽')) throw Error('Нулевые выкупы и явный нулевой прогноз')
if (demand70([{ ...row, qty: null }])[0].status !== 'hold') throw Error('Неизвестные выкупы не равны нулю')
