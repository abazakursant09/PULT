import { prevention } from './prevention239'
import type { PulseShop } from './types'

function check(ok: boolean): void {
  if (!ok) throw new Error('Неверная оценка предотвращения возврата.')
}

const shop: PulseShop = {
  id: '1', label: 'Тест', market: 'ozon', count: 2, revision: '1',
  periods: ['А', 'Б'], suggestions: {}, lines: [],
}
const first = { sku: '001', order: 'А', ref: 'Строка 1', status: 'open',
  outstanding: 110, amount: 90000, qty: 3 }
const second = { ...first, order: 'Б', ref: 'Строка 2', outstanding: 201 }
type Item = Omit<typeof first, 'outstanding'> & { outstanding: number | null }
function estimate(...items: Item[]) {
  const store = { ...shop, returns219: { items, omitted: 0 } }
  return prevention(store, '001')
}

const choice = estimate(first, first, second, { ...first, ref: 'Другая строка' })
check(choice?.kind === 'returns' && choice.gain === 155n && choice.target === null)
check(!!choice?.detail.includes('1,55 ₽') && choice.detail.includes('до затрат'))
check(estimate(first, second, { ...first, order: 'В', ref: 'Строка 3', outstanding: 10 })?.gain === 107n)
check(prevention(shop, '001') === null)
check(estimate(first, first) === null)
check(estimate(first, { ...second, sku: '002' }) === null)
check(estimate(first, { ...second, ref: first.ref }) === null)
check(estimate(first, second, { ...first, outstanding: 99 }) === null)
check(estimate(first, { ...second, outstanding: null }) === null)
check(estimate(first, { ...second, order: '' }) === null)
for (const status of ['closed', 'hold', 'review']) {
  check(estimate(first, { ...second, status }) === null)
}
