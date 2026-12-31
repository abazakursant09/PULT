import { solve } from './solve228'
import type { Input, Line, Option, Plan, Terms } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function line(product: string, supplier = 'a'): Line {
  return {
    product, supplier, article: product, unit: 'шт', price: 40, minimum: 1,
    ref: product, qty: 1, good: 1, goods: 40, packing: 5,
  }
}

function option(lines: Line[], value: number, required = 0): Option {
  return { lines, value, required, covered: lines.length }
}

function input(budget: number, override: Partial<Terms> = {}): Input {
  const terms = { minimum: 0, freight: 30, free: null, enabled: true }
  return { budget, terms: { a: { ...terms, ...override }, b: terms }, rates: [], needs: [] }
}

function empty(plan: Plan) {
  check(!plan.orders.length && plan.cost === 0 && plan.gain === 0, 'Ожидался пустой план')
}

const x = option([line('x')], 100, 10)
const y = option([line('y')], 50, 50)
const both = [[x], [y]]
const joint = solve(both, input(90, { minimum: 80, free: 80 }))
check(joint.cost === 90 && joint.gain === 60, 'Общая цель достигается ровно')
check(joint.orders.length === 1 && joint.orders[0].goods === 80 &&
  joint.orders[0].packing === 10 && joint.orders[0].shipping === 0, 'Общий заказ')
empty(solve(both, input(90, { minimum: 81, free: 80 })))
empty(solve(both, input(90, { minimum: 80, free: 81 })))
empty(solve(both, input(89, { minimum: 80, free: 80 })))
empty(solve([[x], [{ ...y, required: 51 }]], input(90, { minimum: 80, free: 80 })))

const z = option([line('z')], 100)
const shared = solve([[x], [z]], input(120))
check(shared.cost === 120 && shared.gain === 80 && shared.orders[0].shipping === 30,
  'Одна доставка на поставщика при отсутствии бесплатного порога')
const split = option([line('p'), line('p', 'b')], 200)
empty(solve([[split]], input(149)))
empty(solve([[split]], input(150, { enabled: false })))
const separate = solve([[split]], input(150))
check(separate.orders.length === 2 && separate.cost === 150 && separate.gain === 50,
  'Разные поставщики оплачиваются отдельно')

const alternative = option([line('x', 'b')], 110)
const groups = [[alternative, x], [z]]
const before = JSON.stringify(groups)
check(solve(groups, input(120)).gain === 80, 'Глобальный выбор вместо локального максимума')
const single = solve(groups, input(119))
check(single.gain === 35 && single.orders[0].name === 'b', 'Пропуск группы ради бюджета')
check(JSON.stringify(groups) === before, 'Исходные варианты не должны меняться')
const tie = solve([[x, option([line('x', 'b')], 100)]], input(200))
check(tie.orders.length === 1 && tie.orders[0].name === 'a', 'При равенстве сохраняется порядок')
empty(solve([[], [y]], input(100)))
empty(solve([], input(0)))

let bounded = false
try {
  solve(Array.from({ length: 30 }, (_, i) => [option([line(String(i))], 100)]), input(5000))
} catch (error) {
  bounded = error instanceof Error && error.message.includes('Слишком много')
}
check(bounded, 'Превышение лимита должно прерывать расчёт')
