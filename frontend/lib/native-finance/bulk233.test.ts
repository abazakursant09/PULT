import { bulk } from './bulk233'
import type { Input, Rate } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const terms = { enabled: true, minimum: 900, freight: 100, free: 1200 }
const offer = { supplier: 'А', article: '001', qty: 5, defects: 1, available: 4, packing: 10, confirmed: true }
function rate(minimum: number, price: number): Rate {
  return { supplier: 'А', article: '001', unit: 'шт', minimum, price, ref: 'Тест' }
}
const need = { product: 'Чай', unit: 'шт', qty: 8, parts: [], offers: [offer] }
const input: Input = {
  terms: { А: terms }, budget: 1230, needs: [need],
  rates: [rate(16, 50), rate(14, 80), rate(1, 100), rate(11, 90)],
}
const before = JSON.stringify(input)
const rows = bulk(input, 365, 1000, 1)
const first = rows[0]
check(rows.length === 1 && first.product === 'Чай' && first.supplier === 'А' && first.article === '001',
  'Только следующая достижимая ступень')
check(first.qty === 10 && first.threshold === 15 && first.price === 80 && first.discount === 200,
  'Целые партии с браком и последняя применимая цена')
// 1120 → 1230; проценты 11, хранение 5 × 365. Скидка уже в цене.
check(first.extra === 110 && first.benefit === -1946, 'Доплата, доставка и содержание без перепродажи')
check(JSON.stringify(input) === before, 'Исходный прайс не должен меняться')

const cheaper = { ...input, rates: [rate(1, 100), rate(11, 60)] }
const [saving] = bulk(cheaper, 2, 10000, 1)
check(saving.extra === -90 && saving.benefit === 80, 'Хранение без процентов на отрицательную доплату')
for (const variant of [
  { ...input, budget: 1229, rates: [rate(1, 100), rate(11, 80)] },
  { ...cheaper, budget: 1100 },
  { ...cheaper, terms: { А: { ...terms, minimum: 901 } } },
  { ...input, terms: { А: { ...terms, enabled: false } } },
  { ...input, rates: [rate(1, 100), { ...rate(11, 80), unit: 'кг' }] },
]) check(bulk(variant, 0, 0, 0).length === 0, 'Оба заказа должны соответствовать условиям')

for (const change of [{ available: 2 }, { confirmed: false }, { defects: 5 }]) {
  const needs = [{ ...need, offers: [{ ...offer, ...change }] }]
  check(!bulk({ ...input, needs }, 0, 0, 0).length, 'Нет доступной подтверждённой альтернативы')
}
for (const invalid of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
  let rejected = false
  try { bulk(input, invalid, 0, 0) } catch (error) {
    rejected = error instanceof Error && /[а-я]/i.test(error.message)
  }
  check(rejected, 'Нужна русская ошибка при недопустимом сроке')
}
