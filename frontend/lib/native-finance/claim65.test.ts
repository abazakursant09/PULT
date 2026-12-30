import { claim65 } from './claim65'
import type { PulseShop } from './types'

const base: PulseShop = { id: 'A', label: 'Тест', market: 'ozon', count: 2, revision: '1',
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], suggestions: {}, lines: [] }
const loss = { sku: '001', case: 'C1', status: 'open', label: 'Недостача', reason: 'Остаток не возмещён',
  loss: 950, paid: 600, outstanding: 350, refs: ['Акт 1', 'Выплата 2'] }
function run(...shops: PulseShop[]) {
  return claim65({ shops, entries: [], goal: null, snapshot: null })
}
function report(...items: unknown[]) {
  return { ...base, losses218: { items } }
}
const shop = report(loss)
const [confirmed] = run(shop)
if (confirmed.status !== 'fact' || confirmed.amount !== 350n || confirmed.store !== 'A' ||
    confirmed.sku !== '001' || !confirmed.detail.includes('Акт 1') || !confirmed.detail.includes('Выплата 2')) {
  throw Error('Только остаток с основанием')
}
const disputed = { status: 'review', amount: 5000, label: 'Удержание', reason: 'Сверить акт', refs: ['Строка 5'] }
const [check] = run(report(disputed))
if (check.sku || check.status !== 'check' || check.amount !== null || !check.detail.includes('Строка 5')) {
  throw Error('Спорное списание нельзя распределять или считать долгом')
}
const returned = { ...base, returns219: { items: [{ status: 'open', sku: '002', order: 'P1',
  paid: 300, missing: 1, outstanding: 450, amount: 99999, ref: 'Строка 7', refs: ['Склад 3'] }] } }
if (run(returned)[0].amount !== 450n) throw Error('Возврат покупателю не равен компенсации')
const receipt = { sku: '003', batch: 'B1', refs: ['Акт 3'], recovery217: { state: 'open', outstanding: 250 } }
const received = { ...base, receipts216: [receipt] }
if (run(received)[0].amount !== 250n) throw Error('Остаток по партии')
const shared = { ...shop, receipts216: [{ ...receipt, refs: ['Акт 1'] }] }
for (const source of [shared, report(loss, { ...loss, refs: ['Акт 4'] }),
  report(loss, { ...loss, case: 'C2', refs: ['Выплата 2'] }),
  report({ ...loss, outstanding: 351 }), report({ ...loss, refs: [] }),
  report({ ...loss, status: 'hold' }), report({ ...loss, paid: null }),
  { ...shop, losses218: { items: [loss], error: 'Ошибка сверки' } }]) {
  if (run(source).some(r => r.amount !== null)) throw Error('Неоднозначное основание')
}
const leakOnly = { ...base, source350: [{ title: 'Отдельная строка начислений Ozon',
  sku: '001', amount: -50, status: 'fact', detail: 'Строка 5', action: 'Сверить' }] }
if (run(leakOnly).length || run(shop, shop).length || run(report({ ...loss, status: 'closed' })).length) {
  throw Error('Лишняя претензия')
}
if (run(shop, { ...shop, id: 'B' }).length !== 2) throw Error('Смешаны магазины')
