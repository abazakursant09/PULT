import { claim76 } from './claim76'
import type { Quality76 } from './quality76'

const row: Quality76 = { sku: '001', period: '2026-05-01/2026-05-31', key: 'a',
  lot: 'L1', supplier: 'Поставщик', sold: 8, review: null, reason: null, options: [],
  refund: 90000, compensation: 70000, reverse: 500, damage: 300, markdown: 201,
  reimbursed: 101, liable: true, refs: ['Акт 1'], missing: [] }
const rows = claim76([row, { ...row, key: 'b', refs: ['Акт 2'], liable: false },
  { ...row, key: 'c', refs: ['Акт 3'], reimbursed: 1100 },
  { ...row, key: 'd', refs: ['Старый акт'], period: '2026-04-01/2026-04-30' },
  { ...row, key: 'e', lot: 'L2', liable: false }, { ...row, key: 'f', supplier: 'Другой' },
  { ...row, key: 'g', sku: '002', reimbursed: 1001 }], 'shop')
const [claim, review, other, covered] = rows
if (rows.length !== 4 || claim.store !== 'shop' || claim.sku !== '001' || claim.amount !== 900n ||
    !claim.detail.includes('3 из 8') || !claim.detail.includes('9,00 ₽') ||
    !claim.detail.endsWith(' Источник: Акт 1; Акт 2; Акт 3')) throw Error('Сверка одной партии за последний период')
if (review.status !== 'check' || review.amount !== null || covered.amount !== null ||
    covered.status !== 'check' || other.amount !== 900n) throw Error('Ответственность и возмещение по каждому возврату')
const max = Number.MAX_SAFE_INTEGER
const [exact] = claim76([{ ...row, reverse: max, damage: max, markdown: 0, reimbursed: 0 }], 'shop')
if (exact.amount !== 2n * BigInt(max)) throw Error('Точное сложение копеек')
for (const change of [{ refs: [] }, { reverse: null }, { damage: -1 }, { sold: 0 }, { reimbursed: 0.5 }]) {
  const [held] = claim76([{ ...row, ...change }], 'shop')
  if (held.status !== 'hold' || held.amount !== null) throw Error('Недостаточная база')
}
if (claim76([], 'shop').length) throw Error('Нет возвратов')
