import { learn79 } from './learn79'
import type { Decision79, Plan79 } from './business79'

const a: Decision79 = { store: 'А', market: 'Озон', sku: '01', product: 'Общий', stock: 5,
  cost: 100, net: 200, capacity: 200, pay: '2026-08-10', history: [], season: 100,
  pastPlan: 100, pastActual: 80, expectedProfit: 10000, pastProfit: 7100,
  idle: 0, exits: [], forecast: 120, shared: 3, buy: 112, refs: ['Лист 1'] }
const b = { ...a, store: 'Б', market: 'Яндекс Маркет', pastActual: 120, pastProfit: 11001,
  refs: ['Лист 2', 'Лист 2'] }
const plan: Plan79 = { budget: 50000, opening: 50000, reserve: 0, flows: [], pool: {}, lanes: [a, b] }
const [total, up, down] = learn79(plan, [b, a])
if (total.store !== 'А' || total.amount !== -1899n || !total.detail.includes('200 → 200') ||
    !total.detail.includes('40 шт.') || !total.detail.endsWith(' Источник: Лист 2; Лист 1'))
  throw Error('Противоположные ошибки по магазинам не исчезают из абсолютной оценки.')
if (up.store !== 'Б' || up.sku !== '01' || up.amount !== 1001n || !up.action.includes('120 → 126') ||
    down.store !== 'А' || down.amount !== -2900n || !down.action.includes('120 → 114') ||
    !down.detail.includes('71,00') || !down.detail.endsWith(' Источник: Лист 1'))
  throw Error('Сравнивайте итоговую прибыль, а не прибыль на единицу.')
function one(change: Partial<Decision79>) {
  const row = { ...a, ...change }
  return learn79({ ...plan, lanes: [row] }, [row])[1]
}
if (!one({ pastActual: 0 }).action.includes('120 → 108') ||
    !one({ pastActual: 900 }).action.includes('120 → 132') ||
    !one({ pastPlan: 0 }).action.includes('нет базы') ||
    !one({ forecast: 9, pastActual: 0 }).action.includes('9 → 9'))
  throw Error('Ограничение поправки и отсутствие процентной базы.')
const max = Number.MAX_SAFE_INTEGER
if (one({ expectedProfit: max, pastProfit: -max }).amount !== -2n * BigInt(max) ||
    learn79(plan, []).length || a.forecast !== 120 || a.shared !== 3 || a.buy !== 112)
  throw Error('Точные копейки и неизменный план.')
