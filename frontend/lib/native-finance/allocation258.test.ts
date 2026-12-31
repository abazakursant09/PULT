import { allocation258 } from './allocation258'
import type { Context, Entry } from './types250'
import type { ProfitSku, PulseShop } from './types'
import type { Supply } from './assortment'
import type { Trial } from './scenario'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const supply: Supply = {
  supplierSku: 'общий', asOf: '2026-03-01', stock: 0, reserved: 0, incoming: 0,
  limit: 4, pack: 2, minimum: 2, demand: 4, fixed: 10, netUnit: 160, revenue: 640, series: [4, 4],
}
const trial: Trial = {
  demand: 4, raw: 4, shift: 0, spread: 0, runs: 1, baselineError: 0, correctedError: 0,
  base: 250, test: 250, control: 2, treated: 4, stock: 4, forward: 0, reverse: 0,
  fixed: 0, rates: [0], baseRate: 0,
  ads: { control: 2, exposed: 4, attributed: 4, spend: 80, extraCosts: 20 },
}
function entry(id: string, assortment?: Supply, test?: Trial): Entry {
  const p = { sales: 1000, refunds: 0, fee: 0, delivery: 0, ads: 0, other: 0,
    qty: 4, previous: 0, current: 0 }
  const item: ProfitSku = { sku: '01', unit: 'шт', pair: [p, p], net: true, assortment, trial: test }
  const shop: PulseShop = { id, label: id, market: 'ozon', count: 1, revision: '1', lines: [],
    suggestions: {}, periods: ['2026-01', '2026-02'], profitBasis: [item] }
  return { shop, row: { item, cost: 100n, ready: true, before: 200n, after: 200n }, points: [],
    outcomes: [{ period: '2026-02', kind: 'ads', expected: 5000n, actual: 99999n }] }
}
function run(entries: Entry[], safe: number | null, gap: number | null = 0) {
  const ctx: Context = { entries, shops: entries.map(e => e.shop), goal: null,
    snapshot: { stamp: 'test', safe, gap, net: 99999, missing: [] } }
  const results = allocation258(ctx)
  check(results.every(r => r.group === 'Бюджет'), 'Группа бюджета')
  return results
}

const a = entry('А', supply)
const b = entry('Б', { ...supply, netUnit: 180 })
const ad = entry('В', undefined, trial)
const shared = run([a, b], 900)
check(shared[0].amount === 310n && shared.some(r => r.store === 'Б' && r.title.includes('4 шт')) &&
  shared.some(r => r.store === 'А' && r.status === 'check'), 'Общий артикул не даёт по четыре штуки каждому')
const mixed = run([a, b, ad], 310)
check(mixed[0].amount === 350n && mixed[0].detail.includes('3,10 ₽') &&
  mixed[0].detail.includes('0,00 ₽'), 'Две единицы лучшего SKU и тест целиком в одном бюджете')
check(mixed.filter(r => r.amount !== null).length === 1, 'Вклад отражён один раз')
check(run([a, b, ad], 309)[0].amount === 200n, 'Нельзя дробить тест или упаковку')
check(run([ad], 99)[0].amount === null, 'Дополнительные расходы тоже требуют денег')

const exclusive = entry('Г', { ...supply, stock: 4, demand: 8 }, trial)
check(run([exclusive], 900)[0].amount === 230n, 'Закупка и реклама одного SKU не суммируются')
check(run([entry('Д', { ...supply, stock: 3, reserved: 1, incoming: 1 })], 900)[0].amount === null,
  'Свободный остаток и товар в пути уменьшают потребность ниже упаковки')
check(run([a, entry('Е', { ...supply, limit: 2 })], 900)[0].status === 'hold', 'Противоречивые лимиты')
check(run([a, a], 900)[0].status === 'hold', 'Повтор магазина и SKU')
check(run([a, entry('Ж', { ...supply, peer: '02' })], 900)[0].amount === 230n, 'Переток спроса исключён')
check(run([entry('З', undefined, { ...trial, ads: { ...trial.ads!, control: 4 } })], 900)[0].amount === null,
  'Атрибуция и журнал не заменяют прирост против контроля')
for (const bad of [run([a], null), run([a], 900, null), run([ad], 900, 1), run([ad], 0)]) {
  check(bad[0].status === 'hold' && bad[0].amount === null, 'Без сверенного остатка нет плана')
}
const max = Number.MAX_SAFE_INTEGER
const huge = entry('И', { ...supply, netUnit: max })
check(run([huge], max)[0].amount === (BigInt(max) - 100n) * 4n - 10n, 'Эффект точнее диапазона number')
const many = entry('К', { ...supply, limit: max, demand: max, pack: 1 })
check(run([many], max)[0].amount === null, 'Превышение лимита не выдаёт частичный план')
