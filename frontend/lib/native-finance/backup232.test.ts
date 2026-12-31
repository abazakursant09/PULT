import { backup } from './backup232'
import { options } from './options228'
import { solve } from './solve228'
import type { Input, Need } from './types228'

function need(product: string, qty: number, net: number, suppliers: string[]): Need {
  return {
    product, unit: 'шт', qty,
    parts: [{ market: 'Тест', store: 'М', sku: product, qty, net, target: 1 }],
    offers: suppliers.map(supplier => ({
      supplier, article: product, qty: 1, defects: 0, available: qty, packing: 0, confirmed: true,
    })),
  }
}

function sample(needs: Need[], budget: number): Input {
  const terms = { enabled: true, minimum: 0, freight: 0, free: null }
  return {
    needs, budget, terms: { A: { ...terms }, B: { ...terms } },
    rates: needs.flatMap(n => n.offers.map(o => ({
      supplier: o.supplier, article: o.article, unit: n.unit, minimum: 1,
      price: o.supplier === 'A' ? 1 : 4, ref: 'Тест',
    }))),
  }
}

const input = sample([need('X', 2, 6, ['A', 'B']), need('Y', 1, 100, ['B'])], 8)
// Original plan buys both X and Y. Removing A leaves room for only two units.
const plan = solve(input.needs.map(n => options(n, input)), input)
const before = JSON.stringify({ input, plan })
const results = backup(input, plan)
if (results.length !== 2 || results.some(r => r.alternative !== null || r.missing !== 1)) {
  throw new Error('Неверный дефицит при исключении поставщика')
}
if (JSON.stringify({ input, plan }) !== before) throw new Error('Изменены исходные данные')

// With only X committed, two X must beat the more profitable mix X + Y.
const onlyX = solve([options(input.needs[0], input)], input)
const [replacement] = backup(input, onlyX)
const order = replacement.alternative?.orders[0]
if (replacement.name !== 'A' || replacement.missing || order?.name !== 'B' ||
    order.lines.length !== 1 || order.lines[0].product !== 'X' || order.lines[0].good !== 2) {
  throw new Error('Прибыльный товар вытеснил обязательную позицию')
}

const split = sample([need('Z', 3, 15, ['A', 'B'])], 30)
split.needs[0].offers[0].available = 1
const mixed = solve([options(split.needs[0], split)], split)
const [withoutA, withoutB] = backup(split, mixed)
if (withoutA.name !== 'A' || withoutA.alternative?.cost !== 12 || withoutA.missing !== 0 ||
    withoutB.name !== 'B' || withoutB.alternative !== null || withoutB.missing !== 2) {
  throw new Error('Неверная замена совместной поставки')
}

const surplus = sample([need('W', 2, 15, ['A', 'B'])], 30)
surplus.needs[0].offers[0].qty = 3
const oversized = solve([options(surplus.needs[0], surplus)], surplus)
if (backup(surplus, oversized)[0].alternative?.cost !== 8) {
  throw new Error('Излишек партии ошибочно включён в потребность')
}
if (backup(input, { orders: [], cost: 0, gain: 0 }).length) throw new Error('Пустой план')
