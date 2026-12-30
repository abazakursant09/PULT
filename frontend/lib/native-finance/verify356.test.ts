import { verify356 } from './verify356'
import type { Entry } from './types250'

function sample(oldPrice = 1000, newPrice = 800, priorQty = 10): Entry {
  const periods = ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14']
  const old = { qty: priorQty, sales: priorQty * oldPrice, fee: 0, refunds: 0,
    previous: 0, current: 0, delivery: 0, ads: 0, other: 0 }
  const now = { ...old, qty: 10, sales: 10 * newPrice }
  const before = BigInt(old.sales - 500 * old.qty)
  const after = BigInt(now.sales - 500 * now.qty)
  return {
    shop: { id: 'shop', market: 'ozon', label: 'Пример', count: 2, revision: 'v1',
      periods, suggestions: {}, lines: [] },
    row: { item: { sku: '001', unit: 'шт', net: false, pair: [old, now] },
      ready: true, cost: 500n, before, after },
    points: [{ ...old, period: periods[0], contribution: before, cost: 500n },
      { ...now, period: periods[1], contribution: after, cost: 500n }],
    outcomes: [],
  }
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

function decision(...entries: Entry[]) {
  const rows = verify356({ entries, shops: [entries[0].shop], goal: null, snapshot: null })
  check(rows.length === 1 && rows[0].amount === null && rows[0].store === 'shop' &&
    rows[0].sku === '001' && !!rows[0].action, 'Одно решение без суммирования вариантов')
  return rows[0]
}

const good = decision(sample())
check(good.status === 'model' && good.title.includes('10,00') && good.detail.includes('от 6') &&
  good.detail.includes('+15,00'), 'Цена и запас при девяти выкупах вместо десяти')
check(decision(sample(1000, 800, 6)).status === 'model', 'Исторический минимум ровно на пороге')
check(decision(sample(1000, 800, 5)).status === 'hold', 'Прошлый объём ниже порога')
const older = sample()
older.points.unshift({ ...older.points[0], period: '2026-01-25/2026-01-31',
  qty: 4, sales: 4000, contribution: 2000n })
check(decision(older).status === 'hold', 'Учитывать и более ранние выкупы')
check(decision(sample(801)).status === 'hold', 'Один потерянный выкуп съедает эффект')
check(decision(sample(500, 500)).title === 'Не снижать цену', 'Нулевой вклад')
check(decision(sample(700)).title === 'Сохранить текущую цену', 'Нет снижения вклада на единицу')
const previousTest = sample()
previousTest.outcomes.push({ period: previousTest.shop.periods[1], kind: 'price', actual: -100n, expected: 50n })
check(decision(previousTest).status === 'hold', 'Ухудшение после предыдущего теста')
for (const edit of [
  (e: Entry) => { e.points.shift() },
  (e: Entry) => { e.points[0].qty++ },
  (e: Entry) => { e.points[0].period = '2026-01-01/2026-01-06' },
  (e: Entry) => { e.row.item.net = true },
  (e: Entry) => { e.row.item.direct = true },
  (e: Entry) => { e.row.item.pair[1].current = 1 },
  (e: Entry) => { e.row.cost = null },
]) {
  const entry = sample()
  edit(entry)
  check(decision(entry).status === 'hold', 'Нет подтверждённой базы для решения')
}
check(decision(sample(), sample()).status === 'hold', 'Повтор SKU')
