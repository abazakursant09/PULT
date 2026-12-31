import { track124 } from './track124'
import type { Group85 } from './plan85'
import type { Econ82 } from './economy82'

const periods = ['2026-01-01/2026-01-10', '2026-01-11/2026-01-20']
const now: Econ82 = { sku: '001', period: periods[1], qty: 10, stock: 9, pack: 1, barcode: null,
  name: null, sales: 10000, ads: 1200, commission: 1000, logistics: 800, storage: 0, other: 0,
  refunds: 0, net: 7000, cogs: 6000, unit: 600, extra: 0, profit: 1000, reason: '', missing: [], refs: ['Акт'] }
const old = { ...now, period: periods[0], ads: 700, net: 7500, profit: 1500, refs: ['База'] }
function group(id: string, change: Partial<Econ82> = {}): Group85 {
  return { shop: { id, market: id === 'А' ? 'ozon' : 'yandex', label: id, count: 1,
    periods, revision: 'r', lines: [], suggestions: {} }, duplicate: false,
    current: [{ ...now, ...change }], before: new Map([[old.sku, old]]) }
}
const run = (groups: Group85[], cash = 0n) => track124(groups, { cash, buffer: 0n, payments: 0n, returns: 0n },
  { А: [3, 1], Б: [3, 1] }, [[], [], [], [], [], []])
const ceiling = (groups: Group85[], cash = 0n) => run(groups, cash).filter(c => !c.store)
const groups = [group('А'), group('Б', { profit: -500, net: 5500, logistics: 2300 })]
const cards = run(groups)
if (!cards.some(c => c.store === 'А' && c.sku === '001' && c.title.includes('насыщение') &&
    c.detail.includes('−5,00 ₽') && c.detail.includes('22,00 ₽') && c.detail.endsWith(' Источник: База; Акт')))
  throw Error('Расход вырос без роста продаж, сверка с прошлым порогом')
if (!cards.some(c => c.status === 'model' && c.detail.includes('17,50 ₽') && c.detail.includes('+7,50 ₽')))
  throw Error('Скидка вместо рекламы, с пересчётом комиссии')
const [cap] = ceiling(groups)
if (ceiling(groups).length !== 1 || !cap.detail.includes('19,00 ₽') ||
    cap.detail !== ceiling(groups, 900000n)[0].detail || cards.some(c => c.amount !== null))
  throw Error('Один потолок, независимый от закупочных денег')
const risk = run([group('А', { stock: 2 })])
if (!risk[0].title.includes('без товара') || risk.some(c => c.title.includes('скидка')) ||
    !risk.some(c => !c.store && c.detail.includes('0,00 ₽'))) throw Error('Пауза до пополнения')
for (const bad of [[group('А'), group('А')], [group('А', { ads: null })],
  [group('А', { stock: null })], [{ ...group('А'), current: [now, now] }]]) {
  if (ceiling(bad)[0].status !== 'hold') throw Error('Нет надёжного общего потолка')
}
if (!run([group('А', { commission: null })]).some(c => c.title.includes('скидка') && c.status === 'hold'))
  throw Error('Не придумывать комиссию')
