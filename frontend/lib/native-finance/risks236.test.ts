import { risks } from './risks236'
import type { PulseShop } from './types'
import type { Metric236 } from './types236'

const shop: PulseShop = {
  id: '1', label: 'Тест', market: 'ozon', revision: '1', count: 2, lines: [], suggestions: {},
  periods: ['2024-02-28/2024-02-29', '2024-03-02/2024-03-03'],
}
const fee: Metric236 = { key: 'fee', label: 'Комиссия', before: 90, after: 100, direction: 'up', ref: 'Строка 1' }
const sales: Metric236 = { key: 'sales', label: 'Продажи', before: 1000, after: 800, direction: 'down', ref: 'Строка 2' }
const result = risks(shop, [fee, sales, { ...fee, key: 'same', before: 100 },
  { ...fee, key: 'cheaper', after: 80 }, { ...sales, key: 'growth', after: 1100 }])
if (result.length !== 2 || result[0].loss !== 200 || result[0].ref !== sales.ref ||
    result[1].loss !== 10 || result[1].key !== fee.key || 'loss' in fee) {
  throw new Error('Нужны только неблагоприятные изменения по убыванию без изменения входных данных.')
}
if (risks({ ...shop, periods: ['2024-01-01/2024-01-01', '2024-01-02/2024-01-02'] }, []).length) {
  throw new Error('Нет показателей — нет рисков.')
}

function reject(periods: string[], metrics: Metric236[] = [fee]) {
  try { risks({ ...shop, periods }, metrics) } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка на русском языке.')
}
for (const periods of [
  [], [shop.periods[0]], [...shop.periods, shop.periods[1]], [...shop.periods].reverse(),
  [shop.periods[0], '2024-02-29/2024-03-01'], [shop.periods[0], '2024-03-01/2024-03-03'],
  ['2023-02-29/2023-03-02', shop.periods[1]], ['2024-2-28/2024-02-29', shop.periods[1]],
  ['2024-02-29/2024-02-28', '2024-03-03/2024-03-02'],
]) reject(periods)
reject(shop.periods, [fee, { ...fee }])
reject(shop.periods, [{ ...fee, ref: ' ' }])
reject(shop.periods, [{ ...fee, direction: 'other' as Metric236['direction'] }])
for (const before of [NaN, Infinity, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.MIN_SAFE_INTEGER]) {
  reject(shop.periods, [{ ...fee, before }])
}
