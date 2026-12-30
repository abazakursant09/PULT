import { board250 } from './board250'
import type { CampaignProof } from './campaign-contribution'
import { digest } from './home236'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const periods = ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14']
const p = { qty: 10, sales: 100000, fee: 10000, delivery: 12000, ads: 6000,
  other: 0, refunds: 0, previous: 0, current: 0 }

function sample(id: string, size: number, cost: bigint) {
  const profitBasis: ProfitSku[] = Array.from({ length: size }, (_, i) => ({
    sku: 'SKU-' + i, unit: 'шт', net: false, pair: [{ ...p }, { ...p }],
  }))
  const campaignContribution: CampaignProof[] = profitBasis.map(({ sku }, i) => ({
    id: 'C' + i, period: periods[1], status: 'verified', spend: '60,00 ₽', refs: ['Акт 1'], action: '',
    skus: [{ sku, retained: 10, adSpend: '60,00 ₽', afterAds: '720,00 ₽', refs: ['Строка ' + (i + 2)] }],
  }))
  const shop: PulseShop & { campaignContribution: CampaignProof[] } = {
    id, label: id, market: 'ozon', periods, count: 2, revision: '1', lines: [], suggestions: {},
    profitBasis, campaignContribution,
  }
  const rows: Row236[] = profitBasis.map(item => ({
    item, before: 72000n - 10n * cost, after: 72000n - 10n * cost, cost, ready: true,
  }))
  return { shop, rows }
}

const a = sample('Первый', 150, 5000n)
const b = sample('Второй', 1, 4000n)
const campaigns = a.shop.campaignContribution
campaigns.push({ ...campaigns[0], period: periods[0] }, { ...campaigns[1] })
const values = { [a.shop.id]: a.rows, [b.shop.id]: b.rows }
const summary = digest([a.shop, b.shop], values, null)
// A stale object with equal fields must not replace the original SKU or its cost.
const clone = { ...a.rows[0], item: { ...a.rows[0].item }, cost: 1n }
const result = board250(summary, { ...values, [a.shop.id]: [...a.rows, clone] }, null, null)
check(result.entries.length === 151 && result.entries[149].row.item === a.rows[149].item,
  'Потеряна последняя строка или нарушен порядок SKU')
check(!result.entries.some(e => e.row.item === clone.item), 'Принята копия SKU из другой версии')
const cards = result.lines.filter(l => l.group === 'Реклама' && /^Кампания C\d+$/.test(l.title))
const first = cards.filter(l => l.store === 'Ozon · Первый')
check(first.length === 150 && first[149].title === 'Кампания C149' && first[149].amount === 22000n,
  'Потерян хвост кампаний или изменён порядок')
check(first[0].amount === 22000n, 'Прошлый период не должен создавать дубль')
check(first[1].status === 'hold' && first[1].amount === null, 'Повтор текущей кампании не заблокирован')
check(cards.some(l => l.store === 'Ozon · Второй' && l.title === 'Кампания C0' && l.amount === 32000n),
  'Смешаны кампании или себестоимость разных магазинов')

const original = summary.reports[1]
const duplicate = { ...original, shop: { ...original.shop, label: 'Копия' } }
const repeated = board250({ ...summary, reports: [original, duplicate] }, values, null, null)
check(!repeated.entries.length, 'Повтор ID магазина должен блокировать историю')
check(repeated.lines.some(l => l.group === 'Данные' && l.status === 'hold' && l.store === 'Ozon · Второй') &&
  !repeated.lines.some(l => l.store === 'Ozon · Копия'), 'Для повторного ID нужна первая подпись')
