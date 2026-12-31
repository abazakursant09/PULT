import type { Input, Rate } from './types228'
import type { Fact } from './types231'
import { trend } from './trend231'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const fact: Fact = {
  supplier: 'А', article: '01', product: 'Товар', unit: 'шт', date: '2026-02-01',
  qty: 10, usable: 8, cost: 1200, price: 100, days: 4, late: null,
}
const rate: Rate = { supplier: 'А', article: '01', unit: 'шт', price: 115, minimum: 10, ref: 'r' }
const offer = { supplier: 'А', article: '01', qty: 5, defects: 1, available: 3, packing: 20, confirmed: true }
const need = { product: 'Товар', unit: 'шт', qty: 1, parts: [], offers: [offer] }
const terms = { minimum: 0, freight: 50, free: null, enabled: true }
const input: Input = {
  budget: 2000, terms: { А: terms }, needs: [need],
  rates: [rate, { ...rate, minimum: 11, price: 80 }, { ...rate, minimum: 1, price: 150 }],
}

const earlier = { ...fact, date: '2026-01-31', price: 90 }
const result = trend([earlier, fact, { ...earlier, price: 95 }], input)
check(result.length === 1 && result[0].old === 100 && result[0].price === 115 &&
  result[0].qty === 10 && result[0].delta === 150, 'Последний заказ и ступень по закупленному объёму')
check(trend([fact], { ...input, rates: [{ ...rate, price: 93 }] })[0].delta === -70, 'Снижение цены')
check(trend([fact, fact], input).length === 1, 'Одинаковые наблюдения')
check(!trend([fact, { ...fact, price: 101 }, earlier], input).length, 'Неоднозначная последняя дата')
check(!trend([fact], { ...input, rates: [rate, { ...rate, price: 99 }] }).length, 'Конфликт ступени')
check(!trend([fact], { ...input, rates: [{ ...rate, minimum: 11 }] }).length, 'Нет подходящей цены')

for (const change of [{ product: 'Другой' }, { supplier: 'Б' }, { article: '1' }, { unit: 'кг' }]) {
  check(!trend([{ ...fact, ...change }], input).length, 'Нет точного соответствия предложения')
}
check(!trend([fact], { ...input, terms: { А: { ...terms, enabled: false } } }).length, 'Отключён')
check(!trend([fact], { ...input, needs: [{ ...need, offers: [{ ...offer, confirmed: false }] }] }).length,
  'Предложение не подтверждено')
check(!trend([fact], { ...input, rates: [{ ...rate, unit: 'уп' }] }).length, 'Другая единица прайса')

let rejected = false
try {
  trend([fact], { ...input, rates: [{ ...rate, price: Number.MAX_SAFE_INTEGER }] })
} catch (error) {
  rejected = error instanceof Error && /[А-Яа-я]/.test(error.message)
}
check(rejected, 'Переполнение суммы')
