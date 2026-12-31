import { budget } from './budget239'
import type { Row236 } from './types236'

const first = { qty: 2, sales: 2000, refunds: 0, fee: 100, delivery: 300,
  ads: 101, other: 0, previous: 0, current: 0 }
const last = { ...first, qty: 3, sales: 3000, delivery: 1200, ads: 500 }
const row: Row236 = {
  item: { sku: '001', unit: 'шт', net: false, pair: [first, last] },
  ready: true, cost: 450n, before: 599n, after: -150n,
}

// Prior ads scale to 151.5 kopecks, rounded to 152. Delivery has a larger gain.
const choice = budget(row)
if (choice?.kind !== 'ads' || choice.target !== 350n || choice.gain !== 348n ||
    !choice.detail.includes('3,50') || !choice.detail.includes('1,52') ||
    !choice.detail.includes('3,48') || !choice.detail.includes('неизменных продажах')) {
  throw new Error('Лимит рекламы и экономия при прежней ставке должны считаться отдельно')
}
if (budget({ ...row, after: -500n })?.target !== 0n) throw new Error('Нулевой лимит допустим')
const impossible = budget({ ...row, after: -501n })
if (impossible?.target !== null || !impossible.title.includes('невозможна') ||
    !impossible.detail.includes('0,01')) throw new Error('Не показан убыток без рекламы')

const stable = budget({ ...row, after: 100n, item: { ...row.item, pair: [first, first] } })
if (stable?.target !== 201n || stable.gain !== null) throw new Error('Необоснованная экономия')

const excluded: Row236[] = [
  { ...row, ready: false }, { ...row, cost: null },
  { ...row, item: { ...row.item, direct: true } },
  { ...row, item: { ...row.item, pair: [{ ...first, previous: 1 }, last] } },
  { ...row, item: { ...row.item, pair: [first, { ...last, refunds: -100, current: 1 }] } },
]
if (excluded.some(entry => budget(entry) !== null)) throw new Error('Несопоставимые данные')
