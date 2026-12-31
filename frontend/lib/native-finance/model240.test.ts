import { model } from './model240'
import type { Row236 } from './types236'
import type { Choice } from './types239'

const current = { qty: 2, sales: 1000, fee: 105, delivery: 200, ads: 100,
  other: 25, refunds: 0, current: 0, previous: 0 }
const prior = { ...current, sales: 1100, delivery: 120, ads: 60 }
const row: Row236 = {
  item: { sku: '001', unit: 'шт', net: false, pair: [prior, current] },
  ready: true, cost: 300n, before: 190n, after: -30n,
}
const ads: Choice = { kind: 'ads', title: 'Реклама', detail: '', gain: 40n, target: 70n }
const freight: Choice = { ...ads, kind: 'freight', gain: 80n, target: 120n }
const price: Choice = { ...ads, kind: 'price', gain: 89n, target: 550n }

function check(choice: Choice, target: bigint, variable: bigint, fixed: bigint): void {
  const result = model(row, choice)
  if (!result || result.kind !== choice.kind || result.qty !== 2 || result.after !== -30n ||
      result.target !== target || result.variable !== variable || result.fixed !== fixed) {
    throw new Error('Неверная модель: ' + choice.kind)
  }
}

check(ads, 60n, 95n, 85n)
check(freight, 120n, 175n, 125n)
check(price, 550n, 184n, 125n) // Комиссия 115,5 коп. округляется до 116.
check({ ...ads, gain: 100n, target: null }, 0n, 95n, 25n)

const invalid: Choice[] = [
  { ...ads, gain: null }, { ...ads, gain: 0n }, { ...ads, gain: -1n },
  { ...ads, gain: 101n }, { ...freight, gain: 201n }, { ...price, gain: 90n },
  { ...price, target: null }, { ...ads, kind: 'returns' },
]
if (invalid.some(c => model(row, c) !== null)) throw new Error('Принят недопустимый сценарий')

const excluded: Row236[] = [
  { ...row, ready: false }, { ...row, cost: null }, { ...row, after: -29n },
  { ...row, item: { ...row.item, direct: true } },
  { ...row, item: { ...row.item, net: true } },
  { ...row, item: { ...row.item, pair: [{ ...prior, previous: 1 }, current] } },
  { ...row, item: { ...row.item, pair: [prior, { ...current, refunds: -1 }] } },
  { ...row, item: { ...row.item, pair: [prior, { ...current, fee: 1.5 }] } },
  { ...row, item: { ...row.item, pair: [prior, { ...current, ads: -1 }] } },
]
if (excluded.some(r => model(r, ads) !== null)) throw new Error('Приняты несопоставимые данные')
if (model({ ...row, after: -29n }, { ...price, gain: 88n }) !== null) {
  throw new Error('Не проверен исходный вклад')
}
