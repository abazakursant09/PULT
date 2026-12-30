import { cycle69 } from './cycle69'
import type { Item68, Pick68 } from './input68'

const row: Item68 = {
  store: 'A', sku: '01', market: 'Ozon', group: null, period: '2026-04',
  qty: 10, cost: 100n, net: 500n, sales: 2000n, ads: 0n, previous: null,
  stock: 0, incoming: 0, days: 30, missing: [],
}
const pick: Pick68 = { store: 'A', sku: '01', units: 1, spend: 100n, gain: 50n }

function check(change: Partial<Item68>, expected: bigint[]) {
  const result = cycle69([{ ...row, ...change }], [pick])
  if (result.length !== 3 || result.some((r, i) =>
    r.status !== 'model' || r.amount !== expected[i] || r.store !== 'A' ||
    r.sku !== '01' || !r.title.includes(String(30 * (i + 1)))
  )) throw new Error('Неверные горизонты или вклад: ' + result.map(r => r.amount).join(','))
}

check({}, [50n, 100n, 200n])
check({ days: 45 }, [0n, 50n, 100n])
check({ days: 91 }, [0n, 0n, 0n])
check({ days: 1, stock: 6, incoming: 2 }, [100n, 600n, 1100n])
check({ days: 10 }, [200n, 700n, 1200n])

function blocked(rows: Item68[], picks = [pick]) {
  const result = cycle69(rows, picks)
  if (result.length !== 1 || result[0].status !== 'hold' || result[0].amount !== null)
    throw new Error('Неоднозначную закупку нельзя моделировать')
}
blocked([])
blocked([row, row])
blocked([row], [pick, pick])
blocked([{ ...row, store: 'B' }])
blocked([{ ...row, days: 0 }])
blocked([{ ...row, days: null }])
blocked([{ ...row, stock: null }])
blocked([{ ...row, incoming: 10 }])
blocked([{ ...row, net: null }])
blocked([row], [{ ...pick, gain: 51n }])
if (cycle69([row], []).length) throw new Error('Нет выбранных SKU')
