import { calibrate64 } from './calibrate64'
import { freight } from './freight239'
import { guard, save240 } from './guard240'
import { journal, remember, type Disk } from './journal241'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'
import type { Context, Entry } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const cache = new Map<string, string>()
const disk: Disk = { getItem: k => cache.get(k) ?? null, setItem: (k, v) => { cache.set(k, v) } }
const period = (n: number) => '2026-01-0' + n + '/2026-01-0' + n
const data = (day: number, other: number): ProfitPeriod => ({
  qty: 10, sales: 10000, fee: 0, delivery: day % 2 ? 1000 : 2000,
  ads: 1000, other, refunds: 0, previous: 0, current: 0,
})
function history(store: string, sku: string, costs: number[]): Entry {
  const samples = costs.map((v, i) => data(i + 1, v))
  const contribution = (p: ProfitPeriod) => BigInt(p.sales - p.delivery - p.ads - p.other) - 5000n
  let latest: Entry | undefined
  for (let i = 1; i < samples.length; i++) {
    const item: ProfitSku = { sku, unit: 'шт', net: false, pair: [samples[i - 1], samples[i]] }
    const shop: PulseShop = { id: store, costScope: store, label: store, market: 'ozon',
      periods: [period(i), period(i + 1)], revision: String(i), count: 2, lines: [], suggestions: {}, profitBasis: [item] }
    const row: Row236 = { item, ready: true, cost: 500n, beforeCost: 500n,
      before: contribution(samples[i - 1]), after: contribution(samples[i]) }
    const option = freight(row)
    const chosen = option && guard(shop, row, [option]).preferred
    if (i % 2 && chosen?.base !== 1000n) throw Error('Ожидался план доставки на 10 ₽')
    check(remember(disk, shop, row, chosen ? save240(shop, row, chosen) : undefined), 'Запись решения')
    latest = journal(shop, row, disk).entry
  }
  return latest!
}
function run(...entries: Entry[]) {
  const ctx: Context = { shops: [...new Set(entries.map(e => e.shop))], entries, goal: null, snapshot: null }
  return calibrate64(ctx).filter(card => card.status === 'model')
}

// Days 3 and 5: actual changes +800 and −200 against two forecasts of +1000.
const a = history('А', '01', [0, 0, 200, 200, 1400, 1400])
const forecast = run(a)
check(forecast.length === 1 && forecast[0].amount === 300n && forecast[0].detail.includes('−7,00 ₽'),
  'Будущий прогноз: 1000 + (−200 − 1200) / 2')
const repeated = { ...a, outcomes: [...a.outcomes, a.outcomes[0]] }
check(run(repeated, repeated)[0]?.amount === 300n && repeated.outcomes.length === 3, 'Без двойного счёта и мутаций')
const conflict = { ...a.outcomes[0], expected: 999n }
check(!run({ ...a, outcomes: [...a.outcomes, conflict] }).length, 'Конфликт периода блокирует поправку')
check(!run({ ...a, choices: [] }).length, 'Неподтверждённый выбор')
check(!run({ ...a, outcomes: a.outcomes.map((o, i) => i ? o : { ...o, kind: 'ads' as const }) }).length,
  'Не объединять рекламу и доставку')

const b = history('Б', '01', [0, 0, 0, 0, 0, 0])
const mixed = run(a, b)
check(mixed.length === 2 && mixed.find(r => r.store === 'Б')?.amount === 1000n &&
  mixed.find(r => r.store === 'А')?.amount === 300n, 'Один SKU в разных магазинах')
const short = history('А', '02', [0, 0, 200, 200])
const shared = { ...a.shop, profitBasis: [a.row.item, short.row.item] }
const separate = run({ ...a, shop: shared }, { ...short, shop: shared })
check(separate.length === 1 && separate[0].sku === '01', 'Не дополнять короткую историю другим SKU')

const future = history('А', '01', [0, 0, 200, 200, 1400, 1400, 6000])
check(future.outcomes.length === 3, 'Нужна фактическая сверка за седьмой день')
const replay = run({ ...a, outcomes: future.outcomes, points: future.points, choices: future.choices })
check(replay.length === 1 && replay[0].amount === 300n, 'Результат седьмого дня не меняет прогноз после шестого')
