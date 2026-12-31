import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import { claims } from './claims238'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const p = { sales: 100, refunds: 0, fee: 0, delivery: 0, ads: 0, other: 20, qty: 1, previous: 0, current: 0 }
const item: ProfitSku = { sku: '01', unit: 'шт', net: true, pair: [p, { ...p, other: 35 }] }
const shop: PulseShop = {
  id: 's', label: 'Тест', market: 'ozon', revision: '1', count: 1, lines: [], suggestions: {},
  periods: ['2026-01', '2026-02'], profitBasis: [item],
}
const row: Row236 = { item, ready: true, before: 80n, after: 65n, cost: 0n }
const open = { status: 'open', sku: '01', label: 'Недостача', reason: 'Учтено возмещение',
  loss: 900, paid: 600, amount: 900, outstanding: 300, refs: ['акт:1', 'выплата:2'] }
const report = { ...shop, losses218: { items: [open, { ...open, refs: ['акт:3'] }] } }
const results = claims(report, [row, row])
check(results.length === 3 && new Set(results.map(r => r.id)).size === 3, 'Уникальные находки')
check(results.every(r => r.kind === 'claims' && JSON.parse(r.id)[0] === shop.id), 'Привязка магазина')
check(results.filter(r => r.level === 'confirmed' && r.amount === 300 && r.tab === 4).length === 2,
  'Только остаток, разные документы с одинаковой суммой не являются дублями')
check(results.some(r => r.level === 'signal' && r.amount === 15 && r.sku === '01'), 'Рост прочих расходов')

const duplicate = { ...shop, losses218: { items: [open, { ...open, refs: [...open.refs].reverse() }] } }
const signals = claims(duplicate, [])
check(signals.length === 1 && signals[0].level === 'signal' && signals[0].amount === 0 &&
  signals[0].detail.includes('не доказывает'), 'Повтор не подтверждает двойное списание')
const held = { ...shop, losses218: { items: [{ ...open, status: 'hold', reason: 'Возможный повтор' }] } }
check(claims(held, [])[0]?.level === 'signal', 'Повтор из проверки отчёта')

for (const change of [{ status: 'closed' }, { status: 'review' }, { status: 'hold' },
  { outstanding: undefined }, { outstanding: 0 }, { outstanding: 1.5 }, { refs: [] }]) {
  const source = { ...shop, losses218: { items: [{ ...open, ...change }] } }
  check(!claims(source, []).some(r => r.level === 'confirmed'), 'Нет подтверждённого остатка')
}
const flat: ProfitSku = { ...item, pair: [p, p] }
check(!claims({ ...shop, profitBasis: [flat] }, [{ ...row, item: flat }]).length, 'Нет роста')
check(!claims(shop, []).length, 'Нет данных')
