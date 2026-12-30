import { assort67 } from './assort67'
import { parity71 } from './parity71'
import type { PulseShop } from './types'

// Normalized synthetic inputs only. This does not exercise XLSX readers.
const spans = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14', '2026-01-15/2026-01-21']
const product = (period: string) => ({ sku: '001', period, sales: 10000, amount: 7000, qty: 2,
  ads: 500, complete: true, missing: [], refs: ['Строка 3'], detail: 'Тест' })
const shops = ['wildberries', 'ozon', 'yandex'].map((market, i) => ({
  id: String(i), market, label: 'Тест', count: 1, revision: '1', costScope: 'test',
  periods: spans.slice(1), lines: [], suggestions: {},
  items66: [{ ...product(spans[2]), previous67: product(spans[1]), past70: spans.slice(0, 2).map(product) }],
} satisfies PulseShop & { items66: unknown[] }))
const disk = {
  getItem(key: string) {
    if (key.startsWith('cost66:')) return '1000'
    if (key.startsWith('item68:')) return JSON.stringify(['0', '0', '10', ''])
    if (key.startsWith('cash68:')) return JSON.stringify(['1000', '0', '0', '30'])
    return null
  },
  setItem() {},
}
const sections = [...Array.from({ length: 22 }, () => ({ name: '', rows: [] })), ...assort67(shops, disk)]
const all = parity71(shops, sections)
if (all.length !== 3 || all.some((r, i) => r.store !== shops[i].id || r.amount !== null ||
    r.status !== 'fact' || !r.title.includes('5 из 5') || r.detail !== all[0].detail))
  throw Error('Одинаковые нормализованные товары дают одинаковые возможности на трёх площадках')

const reduced = sections.map((s, i) => i !== 41 ? s : { ...s, rows: s.rows.map(r =>
  r.store === '1' ? { ...r, status: 'hold' as const } : r) })
const partial = parity71(shops, reduced)
if (partial[1].status !== 'hold' || !partial[1].action.includes('спрос') ||
    partial[0].status !== 'fact' || !partial.every(r => r.detail.includes('4 из 5')))
  throw Error('Отказ по спросу не переносится между магазинами с одинаковым SKU')
if (parity71(shops, []).some(r => r.status !== 'hold') || parity71([], sections).length ||
    parity71([shops[0], shops[0]], sections).some(r => r.status === 'fact'))
  throw Error('Нет отчётов или магазин неоднозначен')
