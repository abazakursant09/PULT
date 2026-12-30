import { attribution255 } from './attribution255'
import type { CampaignProof } from './campaign-contribution'
import type { ProfitSku, PulseShop } from './types'
import type { Entry } from './types250'

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const period = '2026-02-08/2026-02-14'
const p = { sales: 100000, qty: 10, ads: 6000, delivery: 12000, fee: 10000,
  refunds: 0, other: 0, previous: 0, current: 0 }
const item: ProfitSku = { sku: 'A', unit: 'шт', net: false, pair: [p, p] }
const part = { sku: 'A', retained: 10, adSpend: '60,00 ₽', afterAds: '720,00 ₽', refs: ['Строка 3'] }
const proof: CampaignProof = { id: 'C1', period, status: 'verified', spend: '60,00 ₽',
  refs: ['Акт 1'], action: '', skus: [part] }

function run(proofs: CampaignProof[], product = item, cost: bigint | null = 5000n) {
  const shop: PulseShop & { campaignContribution: CampaignProof[] } = {
    id: '1', market: 'ozon', label: 'Тест', count: 2, revision: 'v1',
    periods: ['2026-02-01/2026-02-07', period], lines: [], suggestions: {},
    profitBasis: [product], campaignContribution: proofs,
  }
  const entry: Entry = { shop, row: { item: product, ready: true, cost, before: 0n, after: 22000n },
    points: [], outcomes: [] }
  return attribution255({ shops: [shop], entries: [entry], snapshot: null, goal: null })
}

const verified = run([proof])
check(verified.every(r => r.group === 'Реклама' && r.store === '1'), 'Привязка к магазину')
check(verified.some(r => r.status === 'model' && r.amount === 28000n), 'Расход вычтен только один раз')
check(verified.some(r => r.status === 'fact' && r.amount === 0n), 'Полная сверка расхода')
check(!run([{ ...proof, period: '2026-02-01/2026-02-07' }]).length, 'Другой период')
for (const bad of [[proof, proof], [proof, { ...proof, id: 'C2' }],
  [{ ...proof, spend: '59,00 ₽' }], [{ ...proof, refs: [] }],
  [{ ...proof, skus: [part, part] }], [{ ...proof, status: 'hold' as const }]]) {
  const result = run(bad)
  check(result.length > 0 && result.every(r => r.status === 'hold' && r.amount === null), 'Спорная кампания')
}
check(run([proof], item, null)[0].status === 'hold', 'Нет себестоимости')
const half = { ...proof, spend: '20,00 ₽', skus: [{ ...part, retained: 5, adSpend: '20,00 ₽' }] }
const split = run([half, { ...half, id: 'C2' }])
check(split.filter(r => r.status === 'check' && r.amount === 2000n).length === 1, 'Остаток на SKU')
check(run([proof], item, 8000n).some(r => r.status === 'model' && r.amount === null),
  'При отрицательном вкладе до рекламы нет допустимого бюджета')
const tested: ProfitSku = { ...item, trial: {
  demand: 10, raw: 10, shift: 0, spread: 0, runs: 2, baselineError: 0, correctedError: 0,
  base: 10000, test: 10000, control: 10, treated: 10, stock: 50, forward: 0, reverse: 0,
  fixed: 0, rates: [0, 0, 0], baseRate: 0,
  ads: { control: 7, exposed: 10, attributed: 6, spend: 6000, extraCosts: 0 },
} }
check(run([proof], tested).some(r => r.detail.includes('разница 3, атрибуция 6') &&
  r.action.includes('не обязательно органические')), 'Атрибуция не равна приросту')
