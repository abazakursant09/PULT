import { ads67 } from './ads67'
import type { Input67 } from './input67'

const row: Input67 = { store: 'Тест', sku: '001', period: '2026-01', net: 300n,
  qty: 2, sales: 1000n, cost: 200n, ads: 100n, previous: null, missing: [] }
const [base, cap] = ads67([row])
if (base.status !== 'fact' || base.amount !== 400n || cap.status !== 'model' ||
    cap.amount !== 400n || !cap.action.includes('3,00 ₽')) throw Error('Предел и дополнительный запас')
if ([base, cap].some(r => r.store !== row.store || r.sku !== row.sku || !r.detail.includes(row.period))) {
  throw Error('Привязка к товару')
}
const over = ads67([{ ...row, net: -30n }])[1]
if (over.amount !== 70n || !over.action.includes('0,30 ₽')) throw Error('Превышение лимита')
const zero = ads67([{ ...row, net: -100n }])[1]
if (zero.status !== 'model' || zero.amount !== 0n) throw Error('Допустим нулевой бюджет')
const loss = ads67([{ ...row, net: -101n }])
if (loss[0].amount !== -1n || loss[1].status !== 'hold' || loss[1].amount !== null) {
  throw Error('Нет безубыточного бюджета')
}
if (ads67([{ ...row, ads: 0n }])[1].amount !== 300n) throw Error('Подтверждённый ноль')
const big = 10n ** 24n
if (ads67([{ ...row, sales: big + 1000n, net: big }])[0].amount !== big + 100n) throw Error('Точность')
for (const change of [{ net: null }, { cost: null }, { ads: null }, { ads: -1n }, { missing: ['Комиссия'] }]) {
  const lines = ads67([{ ...row, ...change }])
  if (!lines.length || lines.some(l => l.status !== 'hold' || l.amount !== null)) throw Error('Неполные данные')
}
if (ads67([row, row])[0].status !== 'hold' || ads67([row, { ...row, store: 'Б' }]).length !== 4 ||
    ads67([]).length) throw Error('Изоляция и повторы')
