import { routes256 } from './routes256'
import type { Context } from './types250'

const period = '2026-01-08/2026-01-14'
const a = { sku: '001', period, order: '1', warehouse: 'А', region: 'Север',
  qty: 1, delivery: 100, ref: 'Акт 1' }
const b = { ...a, order: '2', qty: 2, delivery: 1, ref: 'Акт 2' }
const c = { ...a, order: '3', warehouse: 'Б', qty: 2, delivery: 200, ref: 'Акт 3' }

function run(routes256Rows: typeof a[]) {
  const p = { qty: 5, sales: 1000, delivery: 301, fee: 0, ads: 0, other: 0,
    refunds: 0, previous: 0, current: 0 }
  const item = { sku: '001', unit: 'шт', net: false, pair: [p, p] as [typeof p, typeof p] }
  const shop = { id: 'shop', market: 'ozon', label: 'Тест', count: 2, revision: '1',
    periods: ['2026-01-01/2026-01-07', period], lines: [], suggestions: {},
    profitBasis: [item], routes256: routes256Rows }
  const ctx: Context = { shops: [shop], snapshot: null, goal: null, entries: [{
    shop, points: [], outcomes: [], row: { item, ready: true, before: 199n, after: 199n, cost: 100n },
  }] }
  return routes256(ctx)
}

// А: 101 коп. за три единицы. Б: 200 за две. floor(200 - 202/3) = 132.
const findings = run([c, b, a, { ...a }, { ...c, ref: 'Повтор' }])
if (findings.length !== 1 || findings[0].amount !== 132n || findings[0].status !== 'model' ||
    findings[0].group !== 'Склады' || !findings[0].detail.includes('Предел без убытка по SKU в целом: 1,00 ₽/ед.') ||
    !findings[0].action.includes('2,00')) throw new Error('Ошибка расчёта маршрута или лимита')

const conflict = run([a, c, { ...c, delivery: 199 }])
if (!conflict.some(r => r.status === 'hold') || conflict.some(r => r.amount !== null)) {
  throw new Error('Конфликт заказа не исключён')
}
for (const patch of [{ region: 'Юг' }, { sku: '002' }, { period: '2026-01-01/2026-01-07' },
  { qty: 0 }, { delivery: -1 }, { delivery: 0.5 }, { ref: '' }]) {
  if (run([a, b, { ...c, ...patch }]).some(r => r.amount !== null)) {
    throw new Error('Сравнение несопоставимых строк')
  }
}
const more = run([a, b, c, { ...c, order: '4', warehouse: 'В', delivery: 100 }])
if (more.length !== 2 || more.reduce((sum, r) => sum + (r.amount ?? 0n), 0n) !== 164n) {
  throw new Error('Объём склада учтён повторно')
}
if (run([]).length || run([a])[0].amount !== null) throw new Error('Нет подтверждённого сравнения')
