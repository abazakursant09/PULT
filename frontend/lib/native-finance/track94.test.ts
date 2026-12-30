import { track94 } from './track94'
import type { CampaignProof } from './campaign-contribution'
import type { Econ82 } from './economy82'
import type { Group85 } from './plan85'

const period = '2026-05-01/2026-05-31'
const a: Econ82 = { sku: 'A', period, barcode: null, pack: 1, name: null, qty: 10, stock: 2,
  sales: 10000, net: 4500, unit: 500, cogs: 5000, extra: 0, profit: -500, ads: 1000,
  logistics: 4500, commission: 0, storage: 0, other: 0, refunds: 0, missing: [], reason: '', refs: ['Акт'] }
const b = { ...a, sku: 'B', profit: 900, net: 5900, logistics: 3100 }
function proof(sku: string, afterAds: string): CampaignProof {
  return { id: sku, period, spend: '10,00 ₽', status: 'verified', action: '', refs: ['Кампания'],
    skus: [{ sku, retained: 10, afterAds, adSpend: '10,00 ₽', refs: ['Выкупы'] }] }
}
const proofs = [proof('A', '45,00 ₽'), proof('B', '59,00 ₽')]
function group(current = [a, b], campaignContribution = proofs): Group85 {
  const shop = { id: 'М', market: 'ozon', label: 'Тест', count: 1, revision: '1',
    periods: ['2026-04-01/2026-04-30', period], lines: [], suggestions: {}, campaignContribution }
  return { shop, current, before: new Map(), duplicate: false }
}
const budget = { cash: 2200n, buffer: 200n, returns: 100n, payments: 100n }
const run = (g: Group85) => track94([g], budget, {})
const cards = run(group())
const facts = cards.filter(c => c.status === 'fact')
if (facts.length !== 2 || facts[0].amount !== -500n || facts[1].amount !== 900n ||
    facts.some(c => c.store !== 'М' || !c.detail.includes(' Источник: '))) throw Error('Вклад связанных выкупов')
if (cards[0].sku !== 'A' || !cards[0].detail.includes('ДРР 5,00%') ||
    !cards[0].detail.includes('ДРР 10,00%')) throw Error('Отрицательный вклад и предел ДРР')
if (!cards.some(c => c.detail.includes('потолок повтора 18,00')) ||
    !cards.some(c => c.detail.includes('М / B: 3,00')) ||
    cards.some(c => c.status !== 'fact' && c.amount !== null)) throw Error('Сначала покрыть нехватку 2 ₽ из 5 ₽')
for (const g of [group([a, a]), group([a, b], [...proofs, proofs[0]]),
  group([a, b], []), group([{ ...a, ads: null }, b]), group([a, { ...b, stock: 0 }])]) {
  const rows = run(g)
  if (!rows.some(c => c.status === 'hold') ||
      rows.some(c => c.status === 'model' && c.title.startsWith('Перераспределение'))) throw Error('Блокировка переноса')
}
if (!track94([group()], null, {}).some(c => c.status === 'hold' && c.title.includes('бюджет')) ||
    track94([group(), group()], budget, {}).some(c => c.status !== 'hold')) throw Error('Нет бюджета или повтор магазина')
