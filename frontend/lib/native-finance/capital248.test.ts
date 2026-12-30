import { capital248 } from './capital248'
import type { Context, Entry, Point } from './types250'
import type { ProfitSku, PulseShop } from './types'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const periods = ['2026-01-01/2026-01-10', '2026-01-11/2026-01-20']
const p = { qty: 10, sales: 1500, ads: 0, delivery: 0, fee: 0, refunds: 0, other: 0, previous: 0, current: 0 }
function item(sku: string): ProfitSku {
  return { sku, unit: 'шт', net: true, pair: [p, p], assortment: {
    asOf: '2026-01-20', stock: 4, reserved: 0, incoming: 1, limit: 5, fixed: 10,
    pack: 5, minimum: 5, netUnit: 150, revenue: 1500, demand: 10, series: [10, 10], supplierSku: 'общий',
  } }
}
const a = item('А'), b = item('Б')
const shop: PulseShop = { id: 'shop', label: 'Тест', market: 'ozon', count: 2, revision: 'r',
  periods, lines: [], suggestions: {}, profitBasis: [a, b] }
function entry(product: ProfitSku, contribution: bigint): Entry {
  const points: Point[] = periods.map(period => ({ ...p, period, contribution, cost: 100n }))
  return { shop, row: { item: product, ready: true, cost: 100n, before: contribution, after: contribution },
    points, outcomes: [{ period: periods[1], kind: 'ads', expected: 1n, actual: 999999n }] }
}
const snapshot = { stamp: 'test', period: periods[1], net: 600, safe: 800, gap: 0, missing: [] }
const entries = [entry(a, 500n), entry(b, 300n)]
const ctx: Context = { shops: [shop], entries, snapshot, goal: 9999999n }
function find(title: string, changes: Partial<Context> = {}) {
  const insight = capital248({ ...ctx, ...changes }).find(i => i.title.includes(title))
  if (!insight) throw new Error('Нет расчёта: ' + title)
  return insight
}

check(find('на рубль').amount === 50n, 'Вклад делится на себестоимость всего проданного объёма')
check(find('Срок продажи').detail.includes('на 4 дн.') && find('Срок продажи').status === 'model',
  'Срок запаса по темпу продаж, не дата выплаты')
const budget = find('Бюджет')
check(budget.amount === 800n && budget.status === 'model' && budget.action.includes('не сумма к выводу'),
  'Расчётный бюджет после резерва не подтверждает доступность денег для вывода')
const allocation = find('Выбор')
check(allocation.amount === 510n && allocation.detail.includes('А: 5') && !allocation.detail.includes('Б:'),
  'Лимит поставщика и бюджет общие, выбрана более выгодная партия с фиксированными расходами')
check(find('Повторная').detail.includes('без изъятий: 3') && find('Повторная').amount === null,
  'Для партии за 510 копеек при вкладе 240 нужны три цикла без сложных процентов')
const withdrawal = find('Вывод')
check(find('Вывод',{snapshot:{...snapshot,withdrawal:500}}).amount===290n,'Не вывели сверх остатка после заказа')
check(find('Вывод',{snapshot:{...snapshot,withdrawal:0}}).amount===0n,'Проверка резерва важнее закупки')
check(withdrawal.status === 'hold' && withdrawal.amount === null && withdrawal.detail.includes('2,90') &&
  withdrawal.detail.includes('уже выведенной'), 'Остаток после закупки не равен сумме к выводу')
const smallerProfit = find('Вывод', { snapshot: { ...snapshot, net: 100 } })
check(smallerProfit.amount === null && smallerProfit.action.includes('повторно'),
  'Даже небольшая прибыль могла быть изъята и уже отражена в остатке')
for (const change of [{ net: -100 }, { net: 0 }, { safe: 0 }, { safe: 510 }]) {
  const blocked = find('Вывод', { snapshot: { ...snapshot, ...change } })
  check(blocked.status === 'hold' && blocked.amount === null && blocked.action.includes('Не планируйте вывод'),
    'Нет положительной прибыли или свободных денег после закупки')
}
check(find('Вывод', { snapshot: { ...snapshot, period: periods[0] } }).status === 'hold', 'Другой период')

for (const missing of [null, { ...snapshot, safe: null }, { ...snapshot, gap: 1 }, { ...snapshot, gap: null }]) {
  for (const title of ['Бюджет', 'Выбор', 'Повторная', 'Вывод']) {
    const result = find(title, { snapshot: missing })
    check(result.status === 'hold' && result.amount === null, 'Без свободных денег: ' + title)
  }
}
const noStock = entry({ ...a, assortment: null }, 500n)
check(find('Срок продажи', { entries: [noStock] }).status === 'hold', 'Без снимка нет срока оборота')
const unknown = { ...entries[0], row: { ...entries[0].row, cost: null } }
check(find('Отдача', { entries: [unknown] }).amount === null, 'Без цены нет отдачи')
check(find('Выбор', { entries: [entries[0], entries[0]] }).status === 'hold', 'Недопустим повтор SKU')
check(find('Выбор', { snapshot: { ...snapshot, safe: 509 } }).status === 'hold', 'Не хватает на целую партию')
