import { rank77 } from './rank77'
import type { Supply77 } from './suppliers77'

const row: Supply77 = { sku: '001', supplier: 'А', lot: 'L1', period: '2026-05-01/2026-05-31',
  price: 1000, units: 10, short: 1, defects: 2, freight: 400, credit: 100, loss: 200,
  returns: 2, delay: 3, budget: 0, need: 0, net: 0, target: 0, capacity: 0, refs: ['Акт 1', 'Акт 2'] }
const earlier = { ...row, period: '2026-04-01/2026-04-30', price: 1 }
const ranked = rank77([earlier, row, { ...row, supplier: 'Б', lot: 'L2', loss: 199 },
  { ...row, supplier: 'В', lot: 'L3', loss: 199 }, { ...earlier, sku: '002' }], 'shop')
if (ranked.length !== 4 || ranked[3].sku !== '002' || ranked[3].amount !== 73n ||
    ranked[0].amount !== 1500n || !ranked[0].title.includes('№1 · Б') ||
    !ranked[1].title.includes('№1 · В') || !ranked[2].title.includes('№3 · А'))
  throw Error('Сравнение точных дробей до округления, равные места и последний период по SKU')
const fact = ranked[2]
if (fact.store !== 'shop' || fact.amount !== 1500n || fact.status !== 'fact' ||
    !['7 из 10', '10,00%', 'брак 2 (20,00%)', 'возвраты покупателей 2 (20,00%)',
      '3 дн.', ' Источник: Акт 1; Акт 2'].every(s => fact.detail.includes(s)))
  throw Error('Стоимость и показатели поставки')
const huge = Number.MAX_SAFE_INTEGER
if (rank77([{ ...row, price: huge, units: 2, short: 0, defects: 0, returns: 0,
  freight: 1, credit: 0, loss: 0 }], 'shop')[0].amount !== BigInt(huge) + 1n)
  throw Error('Округлять только в конце')
for (const change of [{ units: 3 }, { short: 9 }, { delay: -1 }, { credit: 99999 },
  { defects: 1.5 }, { price: 2 ** 53 }, { refs: [] }]) {
  const [held] = rank77([{ ...row, ...change }], 'shop')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Партия требует сверки')
}
if (rank77([row, row], 'shop').some(r => r.status !== 'hold')) throw Error('Дубли не ранжировать')
