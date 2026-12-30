import type { Input, Rate } from './types228'
import type { Fact } from './types231'
import { forecast } from './forecast232'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function fact(day: string, price: number): Fact {
  return { product: 'А', supplier: 'Тест', article: '01', unit: 'шт', date: '2026-01-' + day,
    qty: 10, usable: 9, price, cost: price * 10, days: 8, late: null }
}

const a = fact('01', 100), b = fact('03', 106), c = fact('07', 110), d = fact('10', 116)
const history = [d, b, a, c]
const terms = { enabled: true, minimum: 0, freight: 30, free: null }
const offer = { supplier: 'Тест', article: '01', qty: 5, available: 2, confirmed: true, defects: 0, packing: 0 }
const need = { product: 'А', unit: 'шт', qty: 10, parts: [], offers: [offer] }
const rate: Rate = { supplier: 'Тест', article: '01', unit: 'шт', price: 120, minimum: 10, ref: 'r' }
const input: Input = {
  terms: { Тест: terms }, needs: [need], budget: 5000,
  rates: [rate, { ...rate, minimum: 1, price: 150 }, { ...rate, minimum: 11, price: 90 }],
}

const result = forecast(history, input)
check(result.length === 1 && result[0].days === 3 && result[0].next === 122,
  'Медианы интервалов 2, 4, 3 и изменений 3, 1, 2')
check(result[0].current === 120 && result[0].qty === 10 && result[0].effect === 20,
  'Эффект относительно действующей ступени, без расходов на хранение')
const three = forecast([a, b, c, b], input)
check(three.length === 1 && three[0].next === 116 && three[0].effect === -40, 'Три даты и снижение')

function skip(facts: Fact[], change: Partial<Input> = {}) {
  check(forecast(facts, { ...input, ...change }).length === 0, 'Прогноз должен быть исключён')
}
skip([a, b, b])
skip([...history, { ...b, price: 107 }])
skip([...history, { ...d, qty: 5 }])
skip([a, b, { ...c, date: '2026-02-30' }])
skip([a, b, { ...c, price: 0 }])
skip([fact('01', 40), fact('02', 20), fact('03', 1)])
for (const change of [{ article: '1' }, { product: 'Б' }, { unit: 'уп' }, { supplier: 'Другой' }, { qty: 9 }]) {
  skip([a, b, { ...c, ...change }])
}
skip(history, { terms: { Тест: { ...terms, enabled: false } } })
skip(history, { needs: [{ ...need, qty: 9 }] })
for (const change of [{ confirmed: false }, { available: 1 }, { qty: 4, available: 3 }, { article: '1' }]) {
  skip(history, { needs: [{ ...need, offers: [{ ...offer, ...change }] }] })
}
for (const change of [{ minimum: 11 }, { price: 0 }, { unit: 'уп' }]) {
  skip(history, { rates: [{ ...rate, ...change }] })
}
skip(history, { rates: [rate, { ...rate, price: 121 }] })
