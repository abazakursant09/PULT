import { order77 } from './order77'
import type { Supply77 } from './suppliers77'

const a: Supply77 = { sku: '001', period: '2026-08', lot: '1', supplier: 'А',
  price: 100, units: 10, short: 1, defects: 1, freight: 40, credit: 20, delay: 0,
  returns: 1, loss: 20, budget: 600, need: 6, net: 160, target: 20, capacity: 4, refs: ['Строка 1'] }
const b = { ...a, supplier: 'Б', price: 120, short: 0, defects: 0, freight: 0, credit: 0,
  loss: 0, capacity: 2, refs: ['Строка 2'] }
const [plan] = order77([a, b, { ...b, period: '2026-07', price: 1 }], 'М')
if (plan.store !== 'М' || plan.sku !== '001' || plan.status !== 'model' || plan.amount !== 500n ||
    !['Б: 2', 'А: 2', '1,08 ₽', 'Покрыто 4 из 6', 'не заказ', ' Источник: Строка 1; Строка 2']
      .every(s => plan.detail.includes(s))) throw Error('Полная стоимость, лимиты, бюджет и предельная цена.')

// Две партии: (100 + 3 × 200) / 4 = 175, общий лимит 2, а не 4.
const x = { ...b, units: 1, price: 100, net: 195 }
const y = { ...x, lot: '2', units: 3, price: 200 }
if (order77([x, y], 'М')[0].amount !== 350n) throw Error('Взвешенная стоимость и единый лимит.')

// Три доли по 100/3 коп. укладываются ровно в 100 коп.
const part = { ...b, units: 3, price: 33, freight: 1, need: 3, budget: 100, capacity: 1 }
const parts = ['А', 'Б', 'В'].map(supplier => ({ ...part, supplier }))
if (order77(parts, 'М')[0].amount !== 100n || order77([part], 'М')[0].amount !== 34n)
  throw Error('Округление только общей суммы вверх.')
for (const sample of [[a, a], [a, { ...b, budget: 700 }], [x, { ...y, capacity: 3 }],
  [{ ...a, short: 10 }], [{ ...a, budget: 129 }], [{ ...a, target: 31 }],
  [{ ...part, net: 53 }], [{ ...a, capacity: 0 }]]) {
  const [held] = order77(sample, 'М')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Конфликт или недоступная закупка.')
}
const separate = order77([a, { ...b, sku: '002' }], 'М')
if (separate.length !== 2 || separate[0].amount !== 520n || separate[1].amount !== 240n)
  throw Error('Нельзя смешивать бюджеты SKU.')
