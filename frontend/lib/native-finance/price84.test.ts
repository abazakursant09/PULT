import type { Econ82 } from './economy82'
import { price84, priceOption84 } from './price84'

const row: Econ82 = { sku: 'А', period: '2026-04-01/2026-04-30', barcode: '001', pack: 1,
  name: null, qty: 10, sales: 10000, net: 8000, ads: null, logistics: null, refunds: null,
  stock: 2, refs: ['Апрель'], missing: [], unit: 600, extra: 0, cogs: 6000, profit: 2000,
  commission: 1000, storage: null, other: null, reason: '' }
const prior = { ...row, period: '2026-03-01/2026-03-31', refs: ['Март'] }
const best = priceOption84(row)
if (!best || best.effect !== 450n || best.stress !== 105n || best.capital !== 0n ||
    !best.label.includes('10,50 ₽')) throw Error('Прирост к факту после комиссии и экономии на одной единице')
const cards = price84([prior, row, { ...prior, sku: 'Б' }], 'М1')
const [card] = cards
if (cards.length !== 1 || card.sku !== 'А' || card.store !== 'М1' || card.status !== 'model' ||
    card.amount !== null || !card.detail.endsWith(' Источник: Март; Апрель')) throw Error('Текущий SKU и источники')
for (const text of ['Текущая', '−5%', '+5%', '−3,00 ₽', '−7,05 ₽', '+4,50 ₽', '+1,05 ₽'])
  if (!card.detail.includes(text)) throw Error(text)

const risky = { ...row, unit: 300, cogs: 3000, profit: 5000 }
if (priceOption84(risky) !== null || !price84([risky], 'М1')[0].title.includes('нет'))
  throw Error('Рост только при прежнем объёме неустойчив')
const uneven = { ...row, qty: 11, sales: 11007, cogs: 6600, profit: 1400 }
if (!price84([uneven], 'М1')[0].detail.includes('до 9 шт.') ||
    !price84([uneven], 'М1')[0].detail.includes('+5% (10,51 ₽)')) throw Error('Целые единицы и цена в копейках')
if (priceOption84({ ...row, commission: 0 })?.stress !== 50n) throw Error('Подтверждённая нулевая комиссия')
for (const change of [{ qty: 9 }, { stock: 0 }, { stock: null }, { unit: null }, { commission: null },
  { commission: 10000 }, { sales: null }, { profit: null }, { refs: [] }, { reason: 'Нет сверки' }]) {
  const item = { ...row, ...change }
  if (priceOption84(item) !== null || price84([item], 'М1')[0].status !== 'hold')
    throw Error('Неполные данные')
}
for (const rows of [[prior, { ...row, barcode: '002' }], [prior, { ...row, pack: 2 }], [row, row]]) {
  if (price84(rows, 'М1')[0].status !== 'hold') throw Error('Повтор или смена товара')
}
