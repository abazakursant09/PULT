import { risk } from './risk231'
import type { Input } from './types228'
import type { Stat } from './types231'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown) {
  try { run() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const terms = { enabled: true, minimum: 0, freight: 0, free: null }
const offer = { supplier: 'А', article: '001', qty: 10, defects: 1, available: 4,
  packing: 0, confirmed: true }
const input: Input = {
  budget: 5000, terms: { А: terms, Б: { ...terms, enabled: false } },
  rates: [{ supplier: 'А', article: '001', unit: 'шт', price: 100, minimum: 1, ref: 'Прайс' }],
  needs: [{ product: 'Товар', unit: 'шт', qty: 5,
    parts: [{ market: 'ozon', store: '1', sku: '01', qty: 5, net: 300, target: 100 }],
    offers: [offer, { ...offer, supplier: 'Б' }, { ...offer, article: '002', confirmed: false }] }],
}
const stat: Stat = { supplier: 'А', article: '001', product: 'Товар', unit: 'шт',
  orders: 2, qty: 6, usable: 5, cost: 600, perGood: 120, days: 3, late: 0, dated: 0 }
const get = (stats: Stat[], deadline: number | null) => risk(input, stats, deadline).needs[0].offers[0]
const before = JSON.stringify([input, stat])
const copy = risk(input, [stat], 3)
const adjusted = copy.needs[0].offers[0]
check(adjusted.defects === 2 && adjusted.available === 4, 'Округление вверх или граница срока неверны.')
copy.terms.А.enabled = false
copy.rates[0].price = 1
copy.needs[0].parts[0].qty = 1
check(JSON.stringify([input, stat]) === before, 'Изменены исходные данные.')
check(get([{ ...stat, usable: 6 }], null).defects === 1, 'Нельзя улучшать исходную оценку.')
check(get([{ ...stat, usable: 0 }], null).defects === 10, 'Вся партия может оказаться браком.')
check(get([{ ...stat, days: 3.5 }], 3).available === 0, 'Превышен срок поставки.')
check(get([], null).available === 4 && get([], 0).available === 0, 'Нет истории поставок.')
check(get([{ ...stat, days: 0 }], 0).available === 4, 'Нулевой срок допустим.')
for (const field of ['supplier', 'article', 'product', 'unit'] as const) {
  const other = { ...stat, [field]: 'Другой' }
  check(get([other], 5).available === 0 && get([other], null).defects === 1, 'Смешаны предложения.')
}
const excluded = risk(input, [], 1).needs[0].offers
check(excluded[1].available === 4 && excluded[2].available === 4, 'Изменены неактивные предложения.')
rejects(() => risk(input, [stat, stat], null))
for (const changes of [{ qty: 0 }, { usable: 7 }, { usable: -1 }, { days: NaN }, { orders: 0 }]) {
  rejects(() => get([{ ...stat, ...changes }], null))
}
for (const days of [-1, 1.5, Infinity]) rejects(() => get([], days))
