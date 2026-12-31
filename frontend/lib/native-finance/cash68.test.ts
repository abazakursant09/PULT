import { cash68 } from './cash68'

const available = cash68(10001n, 2500n, 7500n)
if (available.limit !== 1n || available.rows.length !== 1 || available.rows[0].amount !== 1n ||
    !available.rows[0].detail.includes('0,01 ₽')) throw Error('Свободная копейка после платежей и резерва')

for (const result of [cash68(10000n, 2500n, 7500n), cash68(0n, 0n, 0n)]) {
  if (result.limit !== 0n || result.rows.some(r => r.status !== 'model'))
    throw Error('Нулевой лимит без дефицита')
}

const gap = cash68(7000n, 2500n, 7500n)
if (gap.limit !== 0n || gap.rows.length !== 2 || gap.rows[1].amount !== -500n ||
    !gap.rows[1].title.includes('кассового разрыва')) throw Error('Резерв не увеличивает нехватку на платежи')

const reserve = cash68(8000n, 2500n, 7500n)
if (reserve.limit !== 0n || reserve.rows[1].amount !== -2000n ||
    !reserve.rows[1].title.includes('резерв')) throw Error('Платежи покрыты, но резерв неполный')

for (const bad of [null, -1n]) {
  for (const result of [cash68(bad, 0n, 0n), cash68(100n, bad, 0n), cash68(100n, 0n, bad)]) {
    if (result.limit !== null || result.rows[0].status !== 'hold' || result.rows[0].amount !== null)
      throw Error('Не подменять неизвестное значение нулём')
  }
}
const huge = 10n ** 30n
if (cash68(huge + 101n, 100n, huge).limit !== 1n) throw Error('Точность bigint')
