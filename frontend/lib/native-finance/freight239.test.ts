import { freight } from './freight239'
import type { ProfitPeriod, ProfitSku } from './types'
import type { Row236 } from './types236'

const a: ProfitPeriod = { sales: 1000, refunds: 0, fee: 10, delivery: 100, ads: 0,
  other: 0, qty: 3, previous: 0, current: 0 }
const b = { ...a, qty: 4, delivery: 200 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [a, b] }
const row: Row236 = { item, ready: true, before: 50n, after: -101n, cost: 100n }
const choice = freight(row)
if (choice?.kind !== 'freight' || choice.target !== 24n || choice.gain !== 67n ||
    !choice.detail.includes('0,24 ₽') || !choice.detail.includes('1,33 ₽') ||
    !choice.detail.includes('0,67 ₽') || !choice.detail.includes('0,34 ₽')) {
  throw new Error('Проверьте округление потолка, модель при новом объёме и остаточный убыток.')
}
const deficit = freight({ ...row, after: -250n })
if (!deficit || deficit.target !== null || deficit.gain !== 67n ||
    !deficit.detail.includes('дефицит') || !deficit.detail.includes('0,50 ₽')) {
  throw new Error('Даже нулевая доставка не устраняет дефицит.')
}
if (freight({ ...row, after: -200n })?.target !== 0n) throw new Error('Нулевой потолок допустим.')
const cheaper = freight({ ...row, after: 0n, item: { ...item, pair: [a, { ...b, delivery: 120 }] } })
if (cheaper?.target !== 30n || cheaper.gain !== null) throw new Error('Нет положительного эффекта.')
for (const invalid of [
  { ...row, ready: false }, { ...row, cost: null }, { ...row, item: { ...item, direct: true } },
]) {
  if (freight(invalid)) throw new Error('Нет основания для расчёта.')
}
for (const patch of [{ refunds: -10 }, { previous: 1 }, { current: 1 }]) {
  for (const pair of [[{ ...a, ...patch }, b], [a, { ...b, ...patch }]] as ProfitSku['pair'][]) {
    if (freight({ ...row, item: { ...item, pair } })) throw new Error('Исключите возвраты обоих периодов.')
  }
}
if (freight({ ...row, item: { ...item, pair: [a, { ...b, qty: 0 }] } })) {
  throw new Error('Без продаж нет потолка на единицу.')
}
