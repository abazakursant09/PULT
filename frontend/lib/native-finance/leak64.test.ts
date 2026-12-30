import { leak64 } from './leak64'
import type { PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const a = { qty: 2, sales: 1000, delivery: 100, ads: 20, refunds: 0, current: 0, previous: 0, fee: 0, other: 0 }
const b = { ...a, delivery: 300, ads: 70 }
const delivery = { key: 'delivery', before: 100, after: 300, title: 'Доставка',
  ref: 'Акт 1', times: 1, points: [], basis: ['matched', 7] }
const shop: PulseShop = { id: 'A', market: 'ozon', label: 'Тест', periods, count: 2,
  revision: '1', suggestions: {}, profitBasis: [{ sku: '001', unit: 'шт', net: false, pair: [a, b] }],
  lines: [delivery, { ...delivery, key: 'ads:net', before: 20, after: 70 },
    { ...delivery, key: 'ads:click', after: 500 }] }

function run(...shops: PulseShop[]) {
  return leak64({ shops, entries: [], snapshot: null, goal: null })
}
if (run(shop).length) throw Error('Рост расходов и вложенные строки не означают потери')
const mismatch = { ...shop, lines: [{ ...delivery, after: 301 }] }
const [gap] = run(mismatch)
if (gap.amount !== 1n || gap.store !== 'A' || gap.status !== 'check' ||
    !gap.detail.includes('Акт 1')) throw Error('Сверка копеек по SKU')
if (run({ ...shop, lines: [{ ...delivery, after: 301, basis: ['matched', 5] }] }).length) {
  throw Error('Нельзя сравнивать часть периода с полным')
}
if (run(shop, mismatch)[0].amount !== null) throw Error('Повтор магазина')

function corrected(reversed: string, net: string) {
  const part = { key: 'fee', label: 'Комиссия', accrued: '10,00 ₽', reversed, net, refs: ['Строка 5'] }
  return { ...shop, skuDiscountEffect: [{ period: periods[1], sku: '001', status: 'verified', parts: [part] }] }
}
for (const sign of ['', '−']) {
  if (run(corrected(sign + '2,00 ₽', '8,00 ₽')).length) throw Error('Повторное вычитание сторно')
  const [issue] = run(corrected(sign + '2,00 ₽', '8,01 ₽'))
  if (issue.sku !== '001' || issue.amount !== 1n || !issue.detail.includes('Строка 5')) throw Error('Сторно')
}

const charge = (n: number) => ({ title: 'Отдельная строка начислений Ozon', sku: '001',
  status: 'fact', amount: -1234, detail: `2026-01, строка ${n}: Доставка · −12,34 ₽.`, action: 'Сверить' })
const repeated = { ...shop, source350: [charge(1), charge(1), charge(2)] }
const alerts = run(repeated)
if (alerts.length !== 1 || alerts[0].amount !== null || alerts[0].status !== 'check') {
  throw Error('Совпадение списаний не доказывает переплату')
}
