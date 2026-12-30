import { cost82 } from './cost82'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const row: Econ82 = { sku: '001', period: '2026-04-01/2026-04-30', barcode: null, pack: null, name: null,
  qty: 2, stock: null, sales: 10000, net: 6000, ads: 300, logistics: 500, refunds: 1000,
  commission: 800, storage: 200, other: 100, unit: 1500, cogs: 3000, extra: 250, profit: 2750,
  reason: '', refs: ['Акт', 'Акт', 'Отчёт'], missing: [] }
const old = { ...row, period: '2026-03-01/2026-03-31', refs: ['Старый'] }
const rows = [row, old, { ...old, sku: '002', ads: null, missing: ['Реклама'] }]
const [full, noAds] = cost82(rows, 'М1')
if (full.store !== 'М1' || full.sku !== '001' || full.status !== 'fact' || full.amount !== 7250n ||
    !full.detail.endsWith(' Источник: Акт; Отчёт') || rows[0] !== row) throw Error('Итог без двойного списания')
for (const text of ['Комиссия: 8,00', 'Реклама: 3,00', 'Возвраты: 10,00', 'Неразделённый остаток: 11,00',
  'Прибыль: 27,50']) if (!full.detail.includes(text)) throw Error(text)
if (noAds.amount !== full.amount || noAds.status !== 'fact' || !noAds.detail.includes('остаток: 14,00') ||
    !noAds.detail.includes('Прибыль: 27,50')) throw Error('Нет детализации, но подтверждён итог')
const [partial] = cost82([{ ...row, cogs: null, profit: null, reason: 'Нет акта' }], 'М1')
if (partial.status !== 'check' || partial.amount !== 4250n || !partial.action.includes('Нет акта') ||
    partial.detail.includes('Прибыль:')) throw Error('Не восстанавливать себестоимость из цены за единицу')
const [credit] = cost82([{ ...row, net: 10100, extra: 0, cogs: 0, profit: 10100 }], 'М1')
if (credit.amount !== -100n || !credit.detail.includes(rub(-3000n))) throw Error('Сохранить знак остатка')
for (const change of [{ sales: null }, { net: null }, { profit: 2751 }, { ads: -10 }]) {
  const [held] = cost82([old, { ...row, ...change }], 'М1')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Не подставлять прошлый месяц')
}
const max = Number.MAX_SAFE_INTEGER
if (cost82([{ ...row, sales: max, net: -max, profit: null }], 'М1')[0].amount !== 2n * BigInt(max) + 3250n)
  throw Error('Точность копеек')
