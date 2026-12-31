import { capital79, invest79 } from './capital79'
import { safe79 } from './cash79'
import type { Decision79, Plan79 } from './business79'

const a: Decision79 = {
  store: 'a', market: 'Озон', sku: '01', product: 'p', stock: 1, forecast: 5, shared: 2, buy: 0,
  cost: 600, net: 1300, capacity: 1, pay: '2026-08-01', history: [], season: 100,
  pastPlan: 0, pastActual: 0, pastProfit: 0, expectedProfit: 0, idle: 0, exits: [], refs: ['Акт А'],
}
const b = { ...a, store: 'b', market: 'Яндекс Маркет', cost: 500, net: 1000,
  capacity: 8, pay: '2026-08-03', refs: ['Акт Б', 'Акт Б'] }
const c = { ...a, store: 'c', market: 'Вайлдберриз', cost: 1, net: 1 }
const rows = [a, b, c]
const plan: Plan79 = { budget: 1000, opening: 2500, reserve: 200, flows: [], pool: { p: 6 }, lanes: rows }
const picks = invest79(plan, rows)
if (picks.map(r => r.buy).join() !== '0,2,0' || rows.some(r => r.buy))
  throw Error('Единый бюджет и неизменность исходных строк')
const cards = capital79(plan, picks)
if (cards.length !== 2 || cards[0].store !== 'a' || cards[0].amount !== 1000n ||
    cards[1].store !== 'b' || cards[1].sku !== '01' || cards[1].amount !== 1000n ||
    !cards[1].detail.endsWith(' Источник: Акт Б')) throw Error('Итог и строка магазина')

const dated = { ...plan, opening: 200, flows: [{ day: '2026-08-02', amount: 600 }], budget: 600 }
const later = invest79(dated, rows)
if (later.map(r => r.buy).join() !== '0,1,0' || !safe79(dated, later)) throw Error('Оплата после поступления')
if (capital79(dated, [{ ...a, buy: 1 }, b, c])[0].status !== 'hold') throw Error('Нарушен резерв')
const tie = invest79({ ...plan, budget: 600 }, [{ ...a, net: 1100 }, b, c])
if (tie[0].buy || tie[1].buy !== 1) throw Error('Равная прибыль: сохранить остаток')
for (const budget of [0, 499, 500, 600, 999, 1000, 1100, 1600, 2000]) {
  const result = invest79({ ...plan, budget }, rows)
  let best = 0
  for (let x = 0; x <= 1; x++) for (let y = 0; y <= 2; y++)
    if (600 * x + 500 * y <= budget) best = Math.max(best, 700 * x + 500 * y)
  if (result.reduce((n, r) => n + r.buy * (r.net - r.cost), 0) !== best ||
      result.reduce((n, r) => n + r.buy * r.cost, 0) > budget || result[2].buy)
    throw Error('Не совпало с перебором: ' + budget)
}
const large = { ...b, forecast: 100000, capacity: 100000 }
const limited = { ...plan, budget: 20000000, opening: 1200, lanes: [large] }
if (invest79(limited, [large])[0].buy !== 2) throw Error('Большой набор: соблюдать резерв')
