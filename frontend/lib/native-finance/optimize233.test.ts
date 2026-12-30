import { optimize } from './optimize233'
import type { Input, Option } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown) {
  try { run() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const input: Input = {
  budget: 1000, rates: [], needs: [],
  terms: { А: { enabled: true, minimum: 0, freight: 0, free: null } },
}

function option(article: string, goods: number, value: number, qty = 1, required = 0): Option {
  return { value, required, covered: 1, lines: [{
    supplier: 'А', article, product: article, unit: 'шт', ref: 'Прайс',
    price: goods / qty, minimum: 1, qty, good: 1, goods, packing: 0,
  }] }
}

const groups = [[option('01', 100, 180, 10), option('02', 120, 190)]]
const before = JSON.stringify([groups, input])
const chosen = optimize(groups, input, 2, 0, 2)
check(chosen.plan.cost === 120 && chosen.plan.gain === 70 && chosen.net === 66 &&
  chosen.roi === 55, 'Хранение учитывает все заказанные единицы, а не только годные.')
check(JSON.stringify([groups, input]) === before, 'Изменены исходные данные.')

const terms = { А: { enabled: true, minimum: 150, freight: 100, free: 200 } }
const bundle = [[option('01', 100, 140)], [option('02', 100, 140)]]
const combined = optimize(bundle, { ...input, terms, budget: 204 }, 1, 0, 2)
check(combined.plan.orders.length === 1 && combined.plan.orders[0].lines.length === 2 &&
  combined.plan.cost === 200 && combined.net === 76, 'Неверный порог общей корзины.')
const empty = optimize(bundle, { ...input, terms, budget: 203 }, 1, 0, 2)
check(empty.plan.orders.length === 0 && empty.roi === null && empty.net === 0,
  'Бюджет должен покрывать хранение.')

const financed = optimize([[option('03', 300, 400, 1, 70)]], input, 365, 1000, 0)
check(financed.net === 70 && financed.plan.gain === 100 && financed.roi === 23.33,
  'Неверная прибыль после процентов или округление доходности.')
check(!optimize([[option('03', 300, 400, 1, 71)]], input, 365, 1000, 0).plan.orders.length,
  'Цель должна выполняться после процентов.')
const tie = optimize([[option('04', 200, 250), option('05', 100, 150)]], input, 0, 0, 0)
check(tie.plan.cost === 100 && tie.roi === 50, 'При равной прибыли нужна большая доходность.')
rejects(() => optimize(groups, input, -1, 0, 0))
rejects(() => optimize([[option('06', 10, 20, 1.5)]], input, 1, 0, 0))
rejects(() => optimize(Array(30).fill(groups[0]), input, 1, 0, 0))
