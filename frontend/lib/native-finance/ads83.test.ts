import { ads83 } from './ads83'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const row: Econ82 = { sku: '001', period: '2026-04-01/2026-04-30', barcode: null, pack: null,
  name: null, qty: 2, sales: 10001, net: 3500, ads: 2000, logistics: null, refunds: null,
  stock: null, refs: ['Акт', 'Акт', 'Отчёт'], missing: [], unit: 1500, cogs: 3000, extra: 0,
  profit: 500, commission: null, storage: null, other: null, reason: '' }
const old = { ...row, period: '2026-03-01/2026-03-31', refs: ['Старый'] }
const rows = ads83([old, row, { ...old, sku: '002' }], 'А')
const [card] = rows
if (rows.length !== 1 || card.store !== 'А' || card.sku !== '001' || card.status !== 'model' ||
    card.amount !== null || !card.detail.endsWith(' Источник: Акт; Отчёт') ||
    !['лимит 25,00', 'запас 5,00', 'лимит 14,99', 'превышение 5,01'].every(s => card.detail.includes(s)))
  throw Error('Последний общий период, без повторного учёта рекламы, строгий порог 10%')
const [loss] = ads83([{ ...row, profit: -2100 }], 'А')
if (loss.status !== 'check' || !loss.detail.includes('даже без рекламы не хватает 1,00'))
  throw Error('Нет допустимого бюджета даже при отключении рекламы')
const [zero] = ads83([{ ...row, profit: 0, ads: 0 }], 'А')
if (zero.status !== 'model' || !zero.detail.includes('ровно на пределе')) throw Error('Подтверждённый ноль')
for (const change of [{ sales: 0 }, { sales: null }, { ads: -1 }, { ads: null }, { profit: null },
  { reason: 'Не подтверждена себестоимость' }, { refs: [] }, { ads: 0.1 }]) {
  const [held] = ads83([old, { ...row, ...change }], 'А')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Неполные данные')
}
const max = Number.MAX_SAFE_INTEGER
if (!ads83([{ ...row, ads: max, profit: max }], 'А')[0].detail.includes(rub(2n * BigInt(max))) ||
    ads83([row, row], 'А')[0].status !== 'hold' || ads83([], 'А').length) throw Error('Точность и дубли')
