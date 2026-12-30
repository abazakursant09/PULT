import { normalize } from './normalize237'
import type { Metric236 } from './types236'

const metric: Metric236 = { key: 'ads', label: 'Реклама', before: 14, after: 20, direction: 'up', ref: 'Тест' }
const months = ['2025-02-01/2025-02-28', '2025-03-01/2025-03-31']
const scaled = normalize(months, [metric, { ...metric, key: 'net', before: -14 }])
if (scaled.beforeDays !== 28 || scaled.afterDays !== 31 || scaled.metrics[0].before !== 16 ||
    scaled.metrics[1].before !== -16 || scaled.metrics[0].after !== 20 || metric.before !== 14) {
  throw new Error('Неверное округление или изменение исходных данных')
}

const leap = normalize(['2024-01-01/2024-01-31', '2024-02-01/2024-02-29'], [{ ...metric, before: 310 }])
if (leap.afterDays !== 29 || leap.metrics[0].before !== 290) throw new Error('Ошибка високосного месяца')

const equal = normalize(['2024-02-28/2024-02-29', '2024-03-02/2024-03-03'],
  [{ ...metric, before: Number.MAX_SAFE_INTEGER }])
if (equal.beforeDays !== 2 || equal.metrics[0].before !== Number.MAX_SAFE_INTEGER) {
  throw new Error('Ошибка сравнения равных периодов')
}

function reject(periods: string[], before = 1): void {
  try {
    normalize(periods, [{ ...metric, before }])
  } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка проверки данных')
}

reject([])
reject([...months].reverse())
reject([months[0], '2025-02-28/2025-03-27'])
reject(['2025-02-01/2025-02-29', months[1]])
reject(['2025-2-01/2025-02-28', months[1]])
reject(['2025-02-02/2025-02-01', months[1]])
reject([months[0], '2025-03-01/2025-03-30'])
reject(['2024-12-01/2025-01-31', months[1]])
reject(months, 0.5)
reject(months, Number.MAX_SAFE_INTEGER)
