import { bridge82 } from './bridge82'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub } from './money'

const a: Econ82 = {
  sku: '001', period: '2026-04-01/2026-04-30', barcode: '00123', pack: 1, name: null,
  qty: 3, sales: 1000, net: 790, ads: 10, logistics: 20, refunds: 30, stock: null,
  unit: 100, cogs: 300, extra: 50, profit: 440, commission: 40, storage: 50, other: 60,
  reason: '', missing: ['Остаток'], refs: ['Акт 1'],
}
const b: Econ82 = { ...a, period: '2026-05-01/2026-05-31', qty: 4, sales: 1400,
  net: 1205, ads: 20, logistics: 15, refunds: 0, commission: 45, other: 65,
  unit: 110, cogs: 440, extra: 60, profit: 705, refs: ['Акт 2', 'Акт 1'] }
const rows = [b, a]
const [card] = bridge82(rows, 'shop')
if (rows[0] !== b || card.amount !== 265n || card.store !== 'shop' || card.sku !== '001' ||
    card.status !== 'fact' || !card.detail.endsWith(' Источник: Акт 1; Акт 2'))
  throw Error('Прибыль за два полных месяца, порядок и ссылки')
const expected = {
  'Количество': 333n, 'Средняя цена': 67n, 'Себестоимость': -140n,
  'Дополнительные расходы': -10n, 'Реклама': -10n, 'Логистика': 5n, 'Возвраты': 30n,
  'Комиссия': -5n, 'Хранение': 0n, 'Прочие удержания': -5n, 'Остаток': 0n,
}
for (const [label, value] of Object.entries(expected)) {
  if (!card.detail.includes(label + ': ' + rub(value, true))) throw Error('Статья: ' + label)
}
if (Object.values(expected).reduce((sum, value) => sum + value, 0n) !== card.amount)
  throw Error('Не сходится сумма статей')

const get = (patch: Partial<Econ82>) => bridge82([a, { ...b, ...patch }], 'shop')[0]
const partial = get({ commission: null, other: null })
if (partial.amount !== 265n || partial.status !== 'check' || !partial.detail.includes('Остаток: −0,10 ₽'))
  throw Error('Неизвестное удержание не ноль')
const loss = get({ extra: 900, profit: -135 })
if (loss.amount !== -575n || !loss.detail.includes('Остаток: 0,00 ₽')) throw Error('Убыточный период')
if (get({ qty: null }).amount !== 265n || !get({ sales: null }).detail.includes('Остаток: +4,00 ₽'))
  throw Error('Прибыль известна даже без разбивки продаж')
for (const change of [{ profit: null, reason: 'Нет себестоимости' }, { profit: 704 },
  { pack: 2 }, { barcode: '999' }, { period: a.period }, { period: '2026-05-01/2026-05-04' }]) {
  const result = get(change)
  if (result.amount !== null || result.status !== 'hold') throw Error('Нет сопоставимости')
}
if (bridge82([a, a, b], 'shop')[0].status !== 'hold' || bridge82([a], 'shop')[0].status !== 'hold' ||
    bridge82([], 'shop').length) throw Error('Повтор или отсутствие периода')
