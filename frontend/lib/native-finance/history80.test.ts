import { history80, merge80 } from './history80'
import type { Line80, Month80, Run80 } from './business80'

const dec: Month80 = { month: '2025-12', sales: 10, stock: 7, fees: 1200, returns: 2,
  days: 31, out: 1, promoDays: 2, promo: 3, refs: ['Декабрь'] }
const jan = { ...dec, month: '2026-01', sales: 13, stock: 4, fees: 1001, returns: 0, refs: ['Январь'] }
const line: Line80 = { market: 'Озон', store: 'A', sku: '001', barcode: '000123',
  pack: 2, months: [jan], refs: ['Карточка'] }
const extra = { ...line, months: [dec, { ...jan, refs: ['Вторая сверка', 'Январь'] }], refs: ['Акт'] }
const parts = [line, extra, line, { ...line, store: 'B', market: 'Яндекс Маркет' }]
const [first, second] = merge80(parts)
if (first.months.length !== 2 || first.months[0].month !== dec.month || first.months[1].sales !== 13 ||
    first.months[1].refs.join() !== 'Январь,Вторая сверка' || first.refs.join() !== 'Карточка,Акт' ||
    second.store !== 'B' || second.months.length !== 1 || line.refs.length !== 1 || jan.refs.length !== 1)
  throw Error('Хронология, разделение магазинов, объединение источников без изменения входа')

const run: Run80 = { lines: parts, budget: 0, available: 0, actions: [], facts: [], selected: [] }
const [summary, fact, hold] = history80(run)
if (summary.store !== undefined || !summary.detail.includes('1 из 2') ||
    fact.store !== 'A' || fact.sku !== '001' || fact.status !== 'fact' ||
    !['10 → 13 шт. (+3)', '−1,99 ₽', '7 → 4 шт. (-3)', '2 → 0 шт. (-2)',
      ' Источник: Карточка; Акт; Декабрь; Январь; Вторая сверка'].every(s => fact.detail.includes(s)) ||
    hold.status !== 'hold' || hold.amount !== null) throw Error('Сравнение на границе года')

const gap = { ...line, months: [dec, jan, { ...jan, month: '2026-03' }] }
if (history80({ ...run, lines: [gap] })[1].status !== 'hold')
  throw Error('Не брать более старую пару вместо пропущенного месяца')
for (const change of [{ pack: 1 }, { barcode: '123' }, { market: 'ВБ' },
  { months: [{ ...jan, promo: 4 }] }, { months: [{ ...jan, fees: 1002 }] },
  { months: [{ ...jan, month: '2026-13' }] }]) {
  let rejected = false
  try { merge80([line, { ...line, ...change }]) } catch (e) { rejected = e instanceof Error }
  if (!rejected) throw Error('Нельзя молча выбрать версию отчёта')
}
if (history80({ ...run, lines: [] }).length) throw Error('Пустая история')
