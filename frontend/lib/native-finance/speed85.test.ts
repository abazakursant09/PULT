import { speed85 } from './speed85'
import type { Econ82 } from './economy82'

const old: Econ82 = {
  sku: '001', period: '2026-04-01/2026-04-30', barcode: '012', pack: 1, name: null,
  qty: 20, sales: 6000, net: 4000, stock: 5, unit: 100, extra: 0, cogs: 2000, profit: 2000,
  ads: 0, logistics: null, refunds: 0, commission: null, storage: null, other: null,
  refs: ['Акт 1'], missing: [], reason: '',
}
const now = { ...old, period: '2026-05-01/2026-05-31', refs: ['Акт 2'] }
const cards = speed85([now, old, { ...old, sku: '002' }], 'shop')
const [card] = cards
if (cards.length !== 1 || card.status !== 'model' || card.amount !== null ||
    card.store !== 'shop' || card.sku !== '001') throw Error('Только текущий SKU')
// 20/31 is slower than 20/30. Sell 5 existing units before the 13 new ones.
for (const part of ['остаток 5 шт.', 'партия 13 шт. на 13,00 ₽', 'остаток уйдёт за 8 дн.',
  'вся партия — за 28 дн.', 'на 10%', 'остаток уйдёт за 9 дн.', 'вся партия — за 31 дн.',
  ' Источник: Акт 1; Акт 2']) {
  if (!card.detail.includes(part)) throw Error('Не найдено: ' + part)
}
if (!card.action.includes('график выплат') || !card.action.includes('неизвестна'))
  throw Error('Продажа не подтверждает выплату')
const faster = { ...now, qty: 31, cogs: 3100, profit: 900 }
const [limited] = speed85([old, faster], 'shop')
if (!limited.detail.includes('вся партия — за 27 дн.') || !limited.detail.includes('вся партия — за 30 дн.'))
  throw Error('Медленнее первый период, округлять нужно только итоговый срок')
for (const rows of [[now], [now, now, old], [old, { ...now, stock: 18 }],
  [old, { ...now, qty: null }], [old, { ...now, pack: 2 }], [old, { ...now, profit: -1 }]]) {
  const [r] = speed85(rows, 'shop')
  if (r.status !== 'hold' || r.amount !== null || !r.action) throw Error('Нужен отказ с пояснением')
}
if (speed85([], 'shop').length) throw Error('Пустой вход')
