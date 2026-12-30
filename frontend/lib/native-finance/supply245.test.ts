import { supply245 } from './supply245'
import type { Context, Entry, Insight } from './types250'
import type { Supply } from './assortment'

function entry(id: string, patch: Partial<Supply> = {}): Entry {
  const assortment: Supply = {
    asOf: '2026-01-01', stock: 4, reserved: 1, incoming: 0, limit: 12, fixed: 50,
    pack: 3, minimum: 3, netUnit: 300, revenue: 5000, demand: 10, series: [8, 12, 8, 12],
    supplierSku: '001', calendar: {
      production: 2, shipping: 3, intake: 2, eta: null, aged: 0, ageDays: 60, daily: 2,
      offers: { move: { price: 130, limit: 4, days: 2, fee: 20 } },
    }, ...patch,
  }
  const p = { sales: 5000, qty: 10, fee: 100, delivery: 200, ads: 0, refunds: 0, other: 0,
    previous: 0, current: 0 }
  const periods = ['2025-12-19/2025-12-25', '2025-12-26/2026-01-01']
  const e: Entry = {
    shop: { id, label: id, market: 'ozon', periods, revision: '1', count: 2, lines: [], suggestions: {} },
    row: { ready: true, before: 3700n, after: 3600n, cost: 100n,
      item: { sku: id, unit: 'шт', net: false, pair: [p, { ...p, delivery: 300 }], assortment } },
    points: periods.map((period, i) => ({ ...p, period, delivery: i ? 300 : 200,
      cost: 100n, contribution: i ? 3600n : 3700n })),
    outcomes: [{ kind: 'freight', period: periods[1], expected: 100n, actual: -50n }],
  }
  e.shop.profitBasis = [e.row.item]
  return e
}

function run(entries: Entry[], safe = 1300): Insight[] {
  const ctx: Context = { entries, shops: entries.map(e => e.shop), goal: null,
    snapshot: { safe, stamp: 'test', net: null, gap: 0, missing: [] } }
  return supply245(ctx)
}

const data = run([entry('A'), entry('B')])
function expect(group: string, title: string, status: Insight['status'], evidence: string) {
  if (!data.some(r => r.group === group && r.title.startsWith(title) && r.status === status &&
      r.detail.includes(evidence) && r.action.trim())) throw new Error('Нет расчёта: ' + title)
}
expect('Закупки', 'Спрос', 'model', '04.01.2026')
expect('Закупки', 'Страховой', 'model', '2 ед.')
expect('Закупки', 'Дата', 'model', '26.12.2025')
expect('Закупки', 'Упаковки', 'model', '2 пач.')
expect('Закупки', 'Излишек', 'model', '0 залежавшихся')
expect('Закупки', 'Сводный', 'model', '12 ед.')
const amounts = data.filter(r => r.amount !== null)
if (amounts.length !== 1 || amounts[0].amount !== -1300n) throw new Error('Повтор расходов на закупку')
expect('Склады', 'География', 'hold', 'регион')
expect('Склады', 'Хранение', 'model', '3,00')
expect('Склады', 'Маршруты', 'model', '3,90')
expect('Закупки', 'Упаковки', 'model', '0,50')
expect('Закупки', 'Сезонный', 'model', 'не хватит 9')
expect('Склады', 'Проверка габаритов', 'check', '0,30')
expect('Склады', 'Перемещение', 'hold', 'излишка')
expect('Склады', 'Контроль', 'fact', '0,50')

const donor = entry('Донор', { stock: 100 })
donor.row.item.assortment!.calendar!.aged = 10
const surplus = run([donor])
if (!surplus.some(r => r.title.startsWith('Перемещение') && r.status === 'model' &&
    r.detail.includes('4 ед.')) || !surplus.some(r => r.detail.includes('10 залежавшихся'))) {
  throw new Error('Не учтён лимит перемещения залежавшейся партии')
}
const undated = run([entry('В пути', { incoming: 5 })])
if (!undated.some(r => r.title === 'Дата повторного заказа' && r.status === 'hold')) {
  throw new Error('Нельзя назначать дату без срока прихода партии')
}
const seasonal = entry('Сезон')
seasonal.points.unshift({ ...seasonal.points[1], period: '2024-12-26/2025-01-01', qty: 17 })
const charge = { key: 'packing', title: 'Упаковка', before: 100, after: 175,
  ref: 'Акт 1', times: 1, basis: [], points: [] }
seasonal.shop.lines.push(charge, charge, { ...charge, key: 'storage', title: 'Хранение' })
const checks = run([seasonal])
if (!checks.some(r => r.title === 'Сезонный спрос' && r.detail.includes('17 → 10'))) {
  throw new Error('Пропущено сравнение с прошлым годом')
}
const charges = checks.filter(r => r.detail.includes('Акт 1'))
if (charges.length !== 2 || charges.some(r => r.sku || r.amount !== null || !r.detail.includes('1,75'))) {
  throw new Error('Расходы магазина задвоены или перенесены на товар')
}
for (const blocked of [
  run([entry('A', { supplierSku: '' })]), run([entry('A')], 349),
  run([entry('A'), entry('B', { limit: 9 })]), run([entry('A'), entry('A')]),
]) {
  if (blocked.some(r => r.amount !== null)) throw new Error('Необоснованный заказ')
}
