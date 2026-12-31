import { audit71 } from './audit71'
import type { Insight } from './types250'

const row = (store: string, amount: bigint, status: Insight['status'] = 'fact'): Insight =>
  ({ store, sku: '001', amount, status, title: 'Вклад после себестоимости', detail: '', action: '' })
const big = 10n ** 20n
const a = row('А', big), b = row('Б', -big), c = row('В', 0n)
const ranking = [row('В', 0n, 'check'), row('Б', -big, 'check'), a]
const total: Insight = { title: 'Вклад по товарам', amount: 0n, status: 'fact', detail: '', action: '' }
function run(products = [a, b, c], rank = ranking, owner = total) {
  const sections = Array.from({ length: 38 }, () => ({ name: '', rows: [] as Insight[] }))
  sections[21].rows = products
  sections[22].rows = rank
  sections[37].rows = [owner, { ...total, title: 'Прибыль собственника', amount: -500n }]
  return audit71(sections)[0]
}
const ok = run([a, b, c, row('А', 100n, 'model')])
if (ok.status !== 'fact' || ok.amount !== 0n) throw Error('Нулевой итог разных магазинов')
const diff = run(undefined, undefined, { ...total, amount: 1n })
if (diff.status !== 'check' || diff.amount !== -1n) throw Error('Разница в копейку')
if (run(undefined, [row('А', big + 1n), row('Б', -big - 1n), c]).status !== 'check')
  throw Error('Встречные ошибки рейтинга')
if (run([a, b, c, c]).status !== 'check') throw Error('Повтор нулевого SKU')
for (const result of [audit71([])[0], run([]), run(undefined, [a, b]),
  run([a, b, row('В', 0n, 'check')]), run(undefined, undefined, { ...total, status: 'hold' })]) {
  if (result.status !== 'hold' || result.amount !== null) throw Error('Неполная сверка')
}
