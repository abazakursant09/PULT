import type { Input67 } from './input67'
import { loss67 } from './loss67'

const row: Input67 = { store: 'A', sku: '001', period: '2026-05', net: -101n, sales: 10000n,
  qty: 2, cost: 4000n, ads: null, previous: -1n, missing: [] }
const [repeat, once, unknown] = loss67([row, { ...row, store: 'B', previous: 0n },
  { ...row, sku: '002', previous: null }])
if (repeat.store !== 'A' || repeat.sku !== '001' || repeat.amount !== -101n || repeat.status !== 'check' ||
    !repeat.title.includes('кандидат') || !repeat.detail.includes('−0,01 ₽') ||
    !repeat.detail.includes('−1,01 ₽') || !repeat.action.includes('Не снимайте'))
  throw Error('Повтор: только проверка, суммы периодов не складываются')
if (once.store !== 'B' || !once.title.includes('Разовый') || once.title.includes('кандидат'))
  throw Error('Нулевой прошлый вклад не означает повтор')
if (unknown.sku !== '002' || !unknown.detail.includes('не подтверждён') || unknown.title.includes('кандидат'))
  throw Error('Нет истории — нельзя утверждать разовый или повторный минус')
if (loss67([{ ...row, previous: 1n }])[0].title !== once.title) throw Error('Первый минус после плюса')
for (const change of [{ sales: null }, { sales: 0n }, { sales: -1n }, { net: null }, { net: 0n },
  { net: 1n }, { missing: ['Комиссия'] }, { sku: '' }, { store: '' }]) {
  if (loss67([{ ...row, ...change }]).length) throw Error('Нет подтверждённого минуса при продажах')
}
