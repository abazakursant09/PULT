import { options } from './options228'
import type { Input, Need, Rate } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const terms = { enabled: true, minimum: 0, freight: 0, free: null }
const offer = { supplier: 'A', article: 'x', qty: 3, defects: 1, available: 2, packing: 2, confirmed: true }
const part = { market: 'ozon', store: '1', sku: 'a', qty: 3, net: 90, target: 60 }
const need: Need = {
  product: 'P', unit: 'шт', qty: 5,
  parts: [part, { ...part, sku: 'b', qty: 2, net: 80, target: 10 }],
  offers: [offer, { ...offer, supplier: 'B', defects: 0, available: 1 }],
}
function rate(supplier: string, price: number, minimum = 1): Rate {
  return { supplier, article: 'x', unit: 'шт', price, minimum, ref: supplier + minimum }
}
const input: Input = {
  needs: [need], budget: 1000, terms: { A: terms, B: terms },
  rates: [rate('A', 15, 6), rate('B', 10), rate('A', 20)],
}
const rows = options(need, input)
const signatures = rows.map(r => r.lines.map(l => l.supplier + l.qty).join('+')).sort()
check(signatures.join(',') === 'A3,A3+B3,A6,B3', 'Проверка всех сочетаний без лишних партий')
const partial = rows.find(r => r.covered === 2)!
check(partial.value === 160 && partial.required === 20, 'Приоритет по разности выручки и цели')
const tier = rows.find(r => r.covered === 4)!.lines[0]
check(tier.good === 4 && tier.goods === 90 && tier.packing === 4 && tier.ref === 'A6', 'Цена и упаковка')
check(rows.find(r => r.covered === 5)?.value === 430, 'Полное покрытие')
check(need.parts[0] === part && input.rates[0].minimum === 6, 'Входные данные не меняются')

const onlyA = { ...input, terms: { A: terms, B: { ...terms, enabled: false } } }
const discounted = options(need, { ...onlyA, budget: 34, rates: [rate('A', 50), rate('A', 5, 6)] })
check(discounted.length === 1 && discounted[0].covered === 4, 'Скидка после превышения бюджета')
check(options(need, { ...onlyA, rates: [rate('A', 100)] }).length === 0, 'Ниже цели')
check(options(need, { ...onlyA, rates: [rate('A', 5, 7)] }).length === 0, 'Порог не достигнут')

const small = { ...need, qty: 1, parts: [{ ...part, qty: 1, target: 28 }] }
const over = options(small, onlyA)
check(over.length === 1 && over[0].covered === 1 && over[0].value === 90, 'Не оценивать излишек')

let capped = false
try {
  options({ ...need, qty: 500000, parts: [{ ...part, qty: 500000 }],
    offers: [{ ...offer, available: 500000 }] }, { ...input, budget: 1 })
} catch (error) {
  capped = error instanceof Error && /вариантов/.test(error.message)
}
check(capped, 'Ограничение перебора')
