import { ads476 } from './ads476'
import type { Entry } from './types250'

function sample(ads = 6000, sales = 100000): Entry {
  const p = { qty: 10, sales, fee: 10000, delivery: 12000, ads, other: 0,
    refunds: 0, previous: 0, current: 0 }
  return {
    shop: { id: '1', market: 'ozon', label: 'Тест', revision: 'a', count: 2,
      periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], lines: [], suggestions: {} },
    row: { item: { sku: '001', unit: 'шт', net: false, pair: [{ ...p }, p] },
      ready: true, before: 22000n, after: BigInt(sales) - 72000n - BigInt(ads), cost: 5000n },
    points: [], outcomes: [],
  }
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

function run(...entries: Entry[]) {
  entries[0].shop.profitBasis=[entries[0].row.item]
  return ads476({ shops: [entries[0].shop], entries, snapshot: null, goal: null })
}

const orphan=sample()
const missing=ads476({shops:[orphan.shop],entries:[orphan],snapshot:null,goal:null})
check(missing.every(line=>line.amount===null&&line.status==='hold'),'Без товарной базы лимит недоступен')

const [limit] = run(sample())
check(limit.amount === 27999n && limit.status === 'model' && limit.store === '1' &&
  limit.sku === '001' && limit.group === 'Реклама', 'Реклама учтена один раз')
check(limit.action.includes('219,99') && limit.detail.includes('60,00'), 'Запас не равен всему лимиту')
check(run(sample(0))[0].amount === limit.amount, 'Общий лимит не зависит от уже потраченной суммы')
check(run(sample(27999))[0].action.includes('запаса нет'), 'Осталась одна копейка')
check(run(sample(28000))[0].action.includes('0,01'), 'Нулевой вклад не положителен')
check(run(sample(30000))[0].action.includes('20,01'), 'Сокращение до положительного вклада')
check(run(sample(0, 72001))[0].amount === 0n, 'Допустим только нулевой расход')
for (const sales of [72000, 71999]) {
  const [card] = run(sample(1, sales))
  check(card.status === 'hold' && card.amount === null, 'Нет допустимого бюджета')
}
for (const edit of [
  (e: Entry) => { e.row.item.net = true },
  (e: Entry) => { e.row.item.direct = true },
  (e: Entry) => { e.row.ready = false },
  (e: Entry) => { e.row.cost = null },
  (e: Entry) => { e.row.after += 1n },
  (e: Entry) => { e.row.item.pair[1].ads = NaN },
  (e: Entry) => { e.row.item.pair[1].refunds = -1 },
  (e: Entry) => { e.shop.partial = { period: e.shop.periods[1], rows: [
    { sku: '001', realization: '1000', realizationLabel: 'Продажи', missing: ['Комиссия'] }] } },
]) {
  const e = sample()
  edit(e)
  const [card] = run(e)
  check(card.status === 'hold' && card.amount === null, 'Нельзя выводить лимит по неполным данным')
}
const duplicate = run(sample(), sample())
check(duplicate.length === 1 && duplicate[0].amount === null, 'Не удваивать повторный SKU')
