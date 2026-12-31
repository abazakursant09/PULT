import { owner164 } from './owner164'
import type { Econ82 } from './economy82'
import type { Group85 } from './plan85'
import type { Insight } from './types250'

const periods = ['2026-04-01/2026-04-30', '2026-05-01/2026-05-31']
const row: Econ82 = { sku: '001', period: periods[1], barcode: null, pack: null, name: null,
  qty: 4, sales: 15000, net: 13000, ads: 0, logistics: 1000, commission: 1000, stock: 0, refunds: 0,
  refs: ['Файл 2, лист 1, строка 4'], missing: [], unit: null, extra: null, cogs: null, profit: null,
  storage: null, other: null, reason: 'Нет себестоимости' }
const group: Group85 = { shop: { id: 'A', market: 'ozon', label: 'Тест', periods, revision: '1',
  count: 1, lines: [], suggestions: {} }, current: [row], before: new Map(), duplicate: false }
const foreign: Insight = { store: 'B', sku: '001', amount: 100n, status: 'fact', title: 'Чужой',
  detail: ' Источник: Чужой акт', action: 'Проверить' }
const [full] = owner164(group, [[foreign]])
if (full.store !== 'A' || full.amount !== null || full.status !== 'fact' ||
    !['Реклама', 'Остаток', 'Возвраты'].every(label => full.detail.includes(label + ' 1/1 (нулей: 1)')) ||
    !full.detail.endsWith(' Источник: ' + row.refs[0])) throw Error('Явные нули и ссылки текущего магазина')
const other = { ...row, sku: '002', qty: null, sales: null, commission: null, logistics: null,
  stock: null, ads: null, refunds: null, refs: ['Строка 5'] }
const [partial] = owner164({ ...group, current: [row, other] }, [[foreign]])
if (partial.status !== 'check' || !partial.detail.includes('Реклама 1/2 (нулей: 1)') ||
    !['002', 'отправление', 'кампания', '2026-05-31', 'исходная продажа'].every(t => partial.action.includes(t)) ||
    other.ads !== null || partial.detail.includes('Чужой')) throw Error('Пропуск не равен нулю')
for (const current of [[], [row, row], [{ ...row, period: periods[0] }], [{ ...row, refs: [' '] }]]) {
  const cards = owner164({ ...group, current }, [[foreign]])
  if (cards.length !== 1 || cards[0].status !== 'hold') throw Error('Недостоверный охват')
}
