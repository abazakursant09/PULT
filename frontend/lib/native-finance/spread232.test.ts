import { solve } from './solve228'
import { spread } from './spread232'
import type { Input, Option } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const terms = { enabled: true, minimum: 0, free: null, freight: 0 }
const input: Input = {
  budget: 1000, terms: { A: terms, B: terms }, rates: [],
  needs: ['P', 'Q'].map(product => ({ product, unit: 'шт', qty: 2, parts: [], offers: [] })),
}

function option(product: string, a: number, b: number, value = 200, covered = 2): Option {
  const lines = [a, b].flatMap((goods, i) => {
    const supplier = i ? 'B' : 'A'
    const qty = a && b ? 1 : covered
    return goods ? [{ product, supplier, article: product, unit: 'шт', qty, good: qty,
      price: goods / qty, goods, packing: 0, minimum: 1, ref: 'Тест' }] : []
  })
  return { lines, covered, value, required: 0 }
}

const base = option('P', 80, 0)
const plan = solve([[base]], input)
const split = option('P', 70, 30)
const even = option('P', 50, 50)
const result = spread([[base, split, even, option('P', 0, 10, 900, 1)]], input, plan)
check(result?.peak === 50 && result.plan.gain === 100, 'При равной прибыли нужна меньшая доля')
check(result?.shares.length === 2 && result.shares.every(s => s.percent === 50), 'Доли поставщиков')
check(spread([[split, option('P', 55, 55)]], input, plan)?.peak === 70, 'Прибыль важнее дополнительного снижения доли')
check(spread([[even]], input, solve([[even]], input)) === null, 'Нужно строгое снижение')
check(spread([[option('Q', 30, 30)]], input, plan) === null, 'Нельзя заменить один товар другим')
check(spread([[base], [option('Q', 0, 100)]], input, solve([[base], [option('Q', 80, 0)]], input))
  ?.peak === 55.6, 'Доли по совокупным расходам на товары')

const freight: Input = { ...input, budget: 100, terms: { A: terms, B: { ...terms, minimum: 40, freight: 15, free: 50 } } }
check(spread([[split]], freight, plan) === null, 'Минимальная закупка')
check(spread([[option('P', 60, 40)]], freight, plan) === null, 'Доставка превышает бюджет')
check(spread([[even]], freight, plan)?.plan.cost === 100, 'Бесплатная доставка на пороге')
check(spread([[even]], { ...input, terms: { A: terms, B: { ...terms, enabled: false } } }, plan) === null,
  'Отключённый поставщик')
check(spread([[{ ...even, required: 101 }]], input, plan) === null, 'Целевая прибыль')
check(spread([[option('P', 50, 50, 100)]], input, plan)?.plan.gain === 0, 'Допустимая нулевая прибыль')

const large = { ...input, budget: 10000 }
const close = solve([[option('P', 6001, 3999, 11000)]], large)
check(spread([[option('P', 6000, 4000, 11000)]], large, close)?.peak === 60, 'Сравнение до округления')
let capped = false
try { spread(Array.from({ length: 30 }, () => [split]), input, plan) } catch (error) {
  capped = error instanceof Error && /[а-я]/i.test(error.message)
}
check(capped, 'Ограничение точного перебора')
