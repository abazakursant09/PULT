import { fill69 } from './fill69'
import type { PulseShop } from './types'

const start = '2026-01-08', end = '2026-01-14'
const shop: PulseShop = { id: 'S', market: 'ozon', label: 'Тест', revision: '1', count: 2,
  periods: ['2026-01-01/2026-01-07', start + '/' + end], lines: [], suggestions: {} }
const sku = '001'
const balance = { sku, date: end, units: 10 }
const turnover = { status: 'ok', balances: [{ ...balance, date: start, units: 60 }, balance] }
const item = { sku, market: shop.market, stock: 10, balance: 10, incoming: 3, reserved: 5, days: 7, lead: 2 }
const portfolio = { status: 'ok', start, end, items: [item] }
const source = { ...shop, signals: { turnover, portfolio } }
const filled = fill69(source, sku)
if (filled.stock !== 10 || filled.incoming !== 3 || filled.days !== null ||
    !filled.refs.some(r => r.includes(end) && r.includes(sku))) throw Error('Срез на конец периода')

function empty(s: PulseShop, code = sku) {
  const r = fill69(s, code)
  if (r.stock !== null || r.incoming !== null || r.days !== null || r.refs.length) throw Error('Нет подтверждения')
}
empty(shop)
empty(source, '1')
const separate = { ...source, insightPeriods: shop.periods }
empty(separate)
const pending = { ...shop, receipts216: [{ sku, qty: 20, received: 4, status: 'partial', batch: 'Б' }],
  signals: { portfolio: { ...portfolio, items: [{ sku, market: shop.market, reserved: 8, days: 30 }] } } }
empty(pending)
for (const report of [{ ...portfolio, status: 'hold' }, { ...portfolio, end: start },
  { ...portfolio, items: [item, item] }, { ...portfolio, items: [{ ...item, market: 'yandex' }] }]) {
  const s = { ...shop, signals: { portfolio: report } }
  empty(s)
}
const conflict = { ...shop, signals: { portfolio, turnover: { ...turnover, balances: [{ ...balance, units: 9 }] } } }
if (fill69(conflict, sku).stock !== null) throw Error('Противоречивые остатки')
const duplicate = { ...shop, signals: { turnover: { ...turnover, balances: [balance, balance] } } }
empty(duplicate)
const zero = { ...shop, signals: { portfolio: { ...portfolio, items: [{ ...item, stock: 0, balance: 0, incoming: 0 }] } } }
if (fill69(zero, sku).stock !== 0 || fill69(zero, sku).incoming !== 0) throw Error('Подтверждённые нули')
const wb = { ...shop, market: 'wildberries', signals: { turnover } }
empty(wb)
const ym = { ...shop, market: 'yandex', signals: { turnover } }
if (fill69(ym, sku).stock !== 10) throw Error('Остаток ЯМ')
