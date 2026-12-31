import { buy67 } from './buy67'
import type { Input67 } from './input67'

const a: Input67 = { store: 'А', sku: '01', period: '2026-01', qty: 3, cost: 100n, net: 90n,
  sales: 500n, ads: 10n, previous: null, missing: [] }
const b = { ...a, store: 'Б', cost: 75n, qty: 2, net: 60n }
const input = [a, b, { ...a }]
const plan = buy67(input, 351n)
if (plan.length !== 2 || plan[0].store !== 'Б' || plan[0].amount !== 150n ||
    plan[1].store !== 'А' || plan[1].amount !== 200n || !plan[1].detail.includes('0,01 ₽'))
  throw Error('Общий бюджет, порядок по отдаче, целые штуки и повтор SKU')
if (plan.some(r => r.status !== 'model' || r.sku !== '01' || !r.action.includes('резерв')) ||
    !plan[1].detail.includes('0,60 ₽')) throw Error('Условный вклад без повторного вычета себестоимости')
if (input[0] !== a || a.qty !== 3) throw Error('Изменены исходные данные')
if (buy67([a], 100000n)[0].amount !== 300n) throw Error('Не превышать проданный объём')
if (buy67([a, { ...a, period: '2026-02' }], 500n).some(r => r.amount !== null))
  throw Error('Нельзя сложить разные периоды одного SKU')
for (const budget of [null, -1n, 0n, 99n]) {
  if (buy67([a], budget)[0].status !== 'hold') throw Error('Нет денег на целую единицу')
}
for (const change of [{ net: null }, { net: 0n }, { net: -1n }, { cost: null }, { cost: 0n },
  { qty: 0 }, { qty: null }, { qty: 1.5 }, { qty: Number.MAX_SAFE_INTEGER + 1 }]) {
  const [r] = buy67([{ ...a, ...change }], 1000n)
  if (r.status !== 'hold' || r.amount !== null || !r.store || !r.sku) throw Error('Нет основания для закупки')
}
const large = 10n ** 25n
if (buy67([{ ...a, cost: large }], 3n * large - 1n)[0].amount !== 2n * large)
  throw Error('Точный бюджет за пределами number')
