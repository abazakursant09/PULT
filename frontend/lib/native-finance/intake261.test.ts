import { intake261 } from './intake261'
import type { ProfitSku, PulseLine, PulseShop } from './types'

const periods = ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14']
const delivery: PulseLine = {
  key: 'delivery', title: 'Доставка', before: 1234, after: 1579, ref: 'Лист 1, строка 4',
  times: 0, basis: ['matched', 7], points: [],
}
const ad = { ...delivery, key: 'ads:abc', title: 'Клики', basis: ['campaign', '001'] }
const shop: PulseShop = {
  id: '01', label: 'Север', market: 'ozon', periods, count: 1, revision: '1',
  suggestions: {}, lines: [delivery],
}
const data = { qty: 3, sales: 5000, refunds: 0, previous: 0, current: 0,
  fee: 50, ads: 100, other: 0, delivery: 1234 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [data, { ...data, delivery: 1579 }] }
function run(...shops: PulseShop[]) {
  const rows = intake261({ shops, entries: [], goal: null, snapshot: null })
  if (rows.some(r => r.group !== 'Разбор' || !r.store || !r.action ||
      (r.amount !== null && typeof r.amount !== 'bigint'))) throw Error('Неверная структура результата.')
  return rows
}

const first = run(shop)
if (!first.some(r => r.status === 'fact' && r.amount === 1579n &&
    r.detail.includes('+3,45') && r.detail.includes(delivery.ref))) throw Error('Нет расчёта из строк.')
if (!first.some(r => r.status === 'hold' && r.title.startsWith('Сверка'))) throw Error('Нет данных по товарам.')
const withForms = { ...shop, forms: { [periods[1]]: ['Начисления Ozon'] }, profitBasis: [item] }
const matched = run(withForms)
if (!matched.some(r => r.status === 'fact' && r.detail.includes('Начисления Ozon')) ||
    !matched.some(r => r.status === 'hold' && r.title.includes(periods[0]))) throw Error('Смешаны формы периодов.')
if (!matched.some(r => r.status === 'check' && r.detail.includes('Суммы совпали') && r.amount === null)) {
  throw Error('Совпадение итогов не подтверждает связь операций.')
}
const different = run({ ...withForms, lines: [{ ...delivery, before: 1200 }] })
if (!different.some(r => r.status === 'check' && r.detail.includes('различаются'))) throw Error('Пропущено расхождение.')
const tagged = run({ ...withForms, lines: [ad] })
if (!tagged.some(r => r.sku === '001' && r.status === 'check' && r.detail.includes(ad.ref))) throw Error('Нет связи с SKU.')
const foreign = run({ ...withForms, lines: [{ ...ad, basis: ['campaign', '1'] }] })
if (!foreign.some(r => r.sku === '1' && r.status === 'hold')) throw Error('Потеряны ведущие нули SKU.')
const net = run({ ...shop, lines: [ad, { ...delivery, key: 'ads:net', title: 'Реклама', after: 0 }] })
if (net.filter(r => r.amount !== null).length !== 1 || !net.some(r => r.amount === 0n)) throw Error('Двойной учёт рекламы.')
for (const lines of [[], [delivery, delivery], [{ ...delivery, ref: '' }], [{ ...delivery, after: 1.5 }]]) {
  if (run({ ...shop, lines }).some(r => r.amount !== null)) throw Error('Непроверенная сумма.')
}
for (const basis of [[item, item], [{ ...item, direct: true }]]) {
  if (run({ ...withForms, profitBasis: basis }).some(r => r.status === 'check')) throw Error('Ложная сверка.')
}
if (run(shop, shop).some(r => r.status !== 'hold')) throw Error('Повтор магазина.')
if (run({ ...withForms, lines: [{ ...delivery, basis: ['matched', 5] }] }).some(r => r.status === 'check')) {
  throw Error('Часть периода нельзя сверять с полным отчётом.')
}
