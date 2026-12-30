import { value71 } from './value71'
import type { Insight } from './types250'
import type { Saved68 } from './input68'

const a: Saved68 = { store: 'А', sku: '01', period: '2026-01', cost: 100n, units: 3, spend: 300n, gain: 90n }
const b: Saved68 = { ...a, store: 'Б', units: 1, spend: 100n, gain: 10n }
function line(pick: Saved68): Insight & { pick: Saved68 } {
  return { pick, store: pick.store, sku: pick.sku, status: 'model', amount: pick.spend,
    title: 'Партия', detail: 'Весь план: 4,00 ₽', action: 'Сверьте спрос.' }
}
function run(...rows: Insight[]) {
  const sections = Array.from({ length: 27 }, () => ({ name: '', rows: [] as Insight[] }))
  sections[25].rows.push(line({ ...a, store: 'Другой' }))
  sections[26] = { name: 'Бюджет закупки', rows }
  return value71(sections)
}

const total: Insight = { title: 'Итог', detail: 'Все товары', action: 'Сверьте', status: 'model', amount: 400n }
const cards = run(line(a), line({ ...a }), line(b), total, { ...line(a), status: 'hold' })
if (cards[0].amount !== 100n || !cards[0].detail.includes('4,00 ₽') || !cards[0].detail.includes('0,25 ₽'))
  throw Error('Отдача на общий расход, без дублирования партий и итогов')
if (!cards[1].detail.includes('0,99 ₽') || cards.filter(c => c.amount !== null).length !== 1)
  throw Error('Порог до нулевого вклада не является дополнительной выгодой')
if (cards[2].store !== 'Б' || cards[2].sku !== '01') throw Error('Минимальная отдача по позиции')
for (const result of [value71([]), run(total), run(line(a), line({ ...a, gain: 91n })),
  run(line({ ...a, spend: 299n })), run({ ...line(a), sku: '02' })]) {
  if (result.length !== 1 || result[0].status !== 'hold' || result[0].amount !== null)
    throw Error('Нет однозначного плана')
}
if (!run(line({ ...a, gain: 1n }))[1].detail.includes('0,00 ₽')) throw Error('Граница одной копейки')
if (run(line({ ...a, gain: 0n }))[1].status !== 'check') throw Error('Нет запаса на расходы')
const huge = 10n ** 25n
if (run(line({ ...a, cost: huge, spend: 3n * huge, gain: huge + 1n }))[0].amount !== huge + 1n)
  throw Error('Точные копейки bigint')
