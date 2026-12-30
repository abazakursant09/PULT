import type { Econ82 } from './economy82'
import { buy83 } from './buy83'
import { formatDriverMoney as rub } from './money'

const row: Econ82 = {
  sku: '001', period: '2026-05-01/2026-05-31', barcode: null, pack: null, name: null,
  qty: 3, sales: 1001, net: 329, stock: null, ads: null, logistics: null, refunds: 0,
  commission: null, storage: null, other: null, refs: ['Акт 1', 'Акт 1'], missing: [],
  unit: 100, cogs: 300, extra: 30, profit: -1, reason: '',
}
const old = { ...row, period: '2026-04-01/2026-04-30', refs: ['Старый'] }
const cards = buy83([row, old, { ...old, sku: '002' }], 'shop')
const [card] = cards
if (cards.length !== 1 || card.status !== 'model' || card.store !== 'shop' || card.sku !== row.sku ||
    card.amount !== null || !card.detail.endsWith(' Источник: Акт 1')) throw Error('Только общий последний период')
for (const part of ['Безубыточность: до ' + rub(99n), 'скидка от ' + rub(1n), rub(3n, true),
  'Маржа 10% от продаж: до ' + rub(66n), '34,00%', rub(102n, true), 'вклад: ' + rub(101n)]) {
  if (!card.detail.includes(part)) throw Error('Нет расчёта: ' + part)
}
const get = (patch: Partial<Econ82>) => buy83([{ ...row, ...patch }], 'shop')[0]
const high = get({ net: 450, profit: 120 })
if (!high.detail.includes('скидка не нужна') || !high.detail.includes(rub(106n))) throw Error('Цель достигнута')
const free = get({ net: 30, profit: -300 })
if (!free.detail.includes('100,00%') || !free.detail.includes('не хватает ' + rub(101n))) throw Error('Нулевой порог')
if (get({ net: 29, profit: -301 }).status !== 'check') throw Error('Убыток даже при нулевой цене')
for (const patch of [{ qty: 0 }, { unit: null }, { sales: null }, { profit: null },
  { cogs: 301 }, { reason: 'Нет связи возврата' }]) {
  if (get(patch).status !== 'hold') throw Error('Неполный или противоречивый расчёт')
}
if (buy83([row, row], 'shop')[0].status !== 'hold' || buy83([], 'shop').length) throw Error('Повтор или пустой ввод')
