import { ads265 } from './ads265'
import type { ProfitSku, PulseShop } from './types'
import type { Context } from './types250'

function sample(after = -500n): Context {
  const a = { qty: 2, sales: 10000, ads: 500, fee: 100, delivery: 300, refunds: 0,
    other: 0, previous: 0, current: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [a, { ...a, sales: 12000, ads: 1200 }] }
  const line = { key: 'ads:net', title: 'Реклама', before: 500, after: 1250,
    ref: 'Тест', times: 2, points: [], basis: [] }
  const shop: PulseShop = { id: 'S', label: 'Тест', market: 'ozon', count: 2, revision: '1',
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], suggestions: {},
    lines: [line, { ...line, key: 'ads:click' }], profitBasis: [item] }
  return { shops: [shop], goal: null, snapshot: null, entries: [{ shop, points: [], outcomes: [],
    row: { item, before: 100n, after, ready: true, cost: 5450n } }] }
}

const ctx = sample()
ctx.entries.push(ctx.entries[0])
const lines = ads265(ctx)
if (lines.length !== 5 || lines.some(r => r.group !== 'Разбор' || r.store !== 'S' || !r.action)) {
  throw Error('Повтор или неверная область разбора')
}
const audit = lines.find(r => !r.sku)
if (audit?.amount !== 50n || audit.status !== 'check') throw Error('Итог и детализация задвоены')
const ratio = lines.find(r => r.title.includes('ДРР'))
if (!ratio?.detail.includes('5,00% → 10,00%') || !ratio.detail.includes('+5,00 п. п.')) throw Error('Изменение ДРР')
if (!lines.some(r => r.title === 'Вклад до рекламы' && r.amount === 700n)) throw Error('Вклад до рекламы')
if (!lines.some(r => r.status === 'model' && r.amount === 700n)) throw Error('Предел рекламы')
if (!lines.some(r => r.sku === '001' && r.amount === -500n && r.detail.includes('не доказывает'))) {
  throw Error('Вклад не означает отдачу кампании')
}
if (ads265(sample(-1200n)).find(r => r.status === 'model')?.amount !== 0n ||
    ads265(sample(-1201n)).find(r => r.status === 'model')?.amount !== null) throw Error('Граница безубыточности')
const matched = sample(100n)
matched.shops[0].lines[0].after = 1200
const ok = ads265(matched)
if (!ok.some(r => !r.sku && r.status === 'fact' && r.amount === 0n) ||
    ok.some(r => r.title.includes('Отрицательный'))) throw Error('Сверка без расхождений')
matched.entries[0].row.item.pair[1].sales = 0
matched.entries[0].row.cost = null
if (ads265(matched).some(r => r.sku && r.status !== 'hold')) throw Error('Неполные данные')
matched.shops[0].lines.push(matched.shops[0].lines[0])
if (!ads265(matched).some(r => !r.sku && r.status === 'hold')) throw Error('Повтор агрегата')
