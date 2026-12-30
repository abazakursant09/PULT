import { steps } from './steps237'
import type { PulseShop } from './types'
import type { Risk236 } from './types236'

const shop: PulseShop = {
  id: '001', market: 'ozon', label: 'Север', count: 1, revision: '1',
  periods: [], lines: [], suggestions: {},
}
const keys = ['sales', 'returns', 'delivery', 'ads', 'fee', 'other']
const risks: Risk236[] = keys.map((key, i) => ({
  key, label: key, before: 1000, after: i ? 1100 + i : 900,
  direction: i ? 'up' : 'down', loss: 100 + i, ref: 'Строка ' + (i + 1),
}))
const before = JSON.stringify(risks)
const actions = steps(shop, risks)
if (actions.length !== 6 || new Set(actions.map(a => a.id)).size !== 6) {
  throw new Error('Нужна отдельная задача для каждого ухудшения.')
}
const clues = ['выкупов', 'приёмку', 'отправлений', 'кампании', 'ставку', 'сторно']
actions.forEach((action, i) => {
  if (!action.title.startsWith('ozon · Север') || action.priority !== 1 ||
      action.tab !== [2, 5, 1, 1, 1, 1][i] || action.amount !== risks[i].loss ||
      !action.detail.includes(clues[i]) || !action.detail.includes(risks[i].ref) ||
      !action.detail.includes('не ожидаемую экономию')) {
    throw new Error('Проверьте задачу по показателю ' + keys[i])
  }
})
if (steps(shop, [])[0] || steps(shop, [{ ...risks[0], loss: 0 }]).length ||
    JSON.stringify(risks) !== before) throw new Error('Проверьте фильтрацию и неизменность данных.')
if (steps({ ...shop, id: '002' }, risks)[0].id === actions[0].id) {
  throw new Error('Задачи разных магазинов не должны совпадать.')
}
