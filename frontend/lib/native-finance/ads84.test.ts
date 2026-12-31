import { ads84, adsOption84, type Ad84 } from './ads84'
import type { Econ82 } from './economy82'

const row: Econ82 = {
  sku: '001', period: '2026-05-01/2026-05-31', barcode: '01234', pack: 1, name: null,
  qty: 10, sales: 4000, net: 2400, ads: 501, logistics: null, refunds: 0, stock: null,
  unit: 100, extra: 0, cogs: 1000, profit: 1400, commission: null, storage: null,
  other: null, reason: '', refs: ['Акт 1'], missing: [],
}
const evidence: Ad84 = {
  sku: row.sku, period: row.period, barcode: row.barcode, pack: 1, spend: 501,
  linkedQty: 6, controlQty: 4, controlSpend: 0, linked: true, comparable: true,
  marginVerified: true, margin: 1200, controlMargin: 700, upperIncrement: 600, refs: ['Тест 1'],
}
const sample = (patch: Partial<Ad84> = {}) => ({ ...row, ad84: { ...evidence, ...patch } })
const [hold] = ads84([row], 'shop')
if (hold.status !== 'hold' || !hold.detail.includes('5,01 ₽') || !hold.action.includes('выкуп') ||
    !hold.action.includes('контроль') || !hold.action.includes('маржа') || adsOption84(row))
  throw Error('Расход и текущая прибыль не подтверждают отдачу')
const [card] = ads84([sample()], 'shop')
if (card.store !== 'shop' || card.sku !== row.sku || card.status !== 'model' || card.amount !== null ||
    !card.detail.includes('−0,01 ₽') || !card.detail.endsWith(' Источник: Акт 1; Тест 1'))
  throw Error('Разница маржи за вычетом единственного расхода')
const pause = adsOption84(sample())
if (!pause || pause.effect !== 1n || pause.stress !== -99n || pause.capital !== 0n)
  throw Error('Пауза относительно текущего варианта')
for (const change of [{ linked: false }, { comparable: false }, { controlSpend: 1 }, { spend: 500 },
  { linkedQty: 11 }, { refs: [] }, { marginVerified: false }, { sku: '002' }, { pack: 2 }]) {
  const r = sample(change)
  if (ads84([r], 'shop')[0].status !== 'hold' || adsOption84(r)) throw Error('Нет доказательств')
}
for (const change of [{ upperIncrement: null }, { upperIncrement: 499 }, { margin: 1201 }, { margin: 1300 }]) {
  const r = sample(change)
  if (ads84([r], 'shop')[0].status !== 'model' || adsOption84(r)) throw Error('Нельзя приписывать прирост паузе')
}
const prior = { ...row, period: '2026-04-01/2026-04-30' }
for (const conflict of [{ ...prior, pack: 2 }, { ...prior, barcode: '1234' }, sample()]) {
  if (ads84([sample(), conflict], 'shop')[0].status !== 'hold') throw Error('Смена товара или повтор')
}
const current = ads84([prior, { ...prior, sku: '002' }, sample()], 'shop')
if (current.length !== 1 || current[0].status !== 'model') throw Error('Только текущий период')
