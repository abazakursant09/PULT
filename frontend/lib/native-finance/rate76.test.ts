import { rate76 } from './rate76'
import type { Quality76 } from './quality76'

const a: Quality76 = { sku: '001', period: '2026-07-01/2026-07-31', key: '1', lot: 'А',
  supplier: 'П', sold: 10, reason: null, review: null, reverse: 100, damage: 40, markdown: 20,
  reimbursed: 10, compensation: 900, refund: 4000, liable: false, options: [],
  missing: [], refs: ['Лист 1'] }
const b = { ...a, period: '2026-08-01/2026-08-31', key: '2', refs: ['Лист 2'], sold: 20 }
const c = { ...b, key: '3' }
const d = { ...b, key: '4', lot: 'Б', sold: 30 }
const [row] = rate76([a, b, c, d], 'М')
if (row.store !== 'М' || row.sku !== '001' || row.amount !== 300n ||
    !['1 из 10 (10,00%)', '3 из 50 (6,00%)', '1,50', '4,50', '7,50', '+3,00',
      'Причина изменения не установлена', ' Источник: Лист 1; Лист 2'].every(s => row.detail.includes(s)))
  throw Error('Объём по партиям, доля, потери и пересчёт на 50 продаж.')
const old = { ...a, key: '0', period: '2026-06-01/2026-06-30', refs: ['Архив'] }
const two = rate76([b, old, a, { ...a, key: '5', sku: '002' },
  { ...b, key: '6', sku: '002', sold: 10, damage: 41 }], 'М')
if (two.length !== 2 || two[0].detail.includes('Архив') || two[1].amount !== -1n)
  throw Error('Только последние два месяца, без смешения SKU.')
for (const rows of [[a], [old, a], [a, { ...b, period: '2026-10' }],
  [a, { ...b, period: '2026-08-01/2026-08-30' }], [a, b, { ...c, sold: 21 }],
  [a, { ...b, sold: 1 }, { ...c, sold: 1 }], [a, { ...b, reverse: null }],
  [a, { ...b, sku: '002' }]]) {
  const held = rate76(rows, 'М')
  if (!held.length || held.some(r => r.amount !== null || r.status !== 'hold')) throw Error('Недостаточная база.')
}
const large = Number.MAX_SAFE_INTEGER
if (rate76([{ ...a, reverse: large, sold: 1 }, { ...b, sold: 2 }], 'М')[0].amount !==
    (BigInt(large) + 50n) * 2n - 150n || rate76([], 'М').length)
  throw Error('Точные копейки без переполнения, пустой ввод.')
