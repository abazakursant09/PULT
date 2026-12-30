import { reconcile397 } from './reconcile397'
import type { PulseLine, PulseShop } from './types'

const periods = ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14']
const line = (key: string, after: number): PulseLine => ({
  key, after, before: 10, title: key, ref: 'Лист ' + key, times: 1, points: [], basis: [],
})
const record = { title: 'Начисления', detail: 'Строка 4', action: 'Сверьте акт.', status: 'fact',
  sku: '001', amount: 100 }
const shop = {
  id: 'A', label: 'Тест', market: 'ozon', revision: '1', count: 2, periods, suggestions: {},
  forms: Object.fromEntries(periods.map(p => [p, ['Начисления Ozon']])),
  lines: [line('ads:net', 100), line('ads:click', 100)],
  source350: [record, { ...record, title: 'В том числе реклама' }],
}
function run(...shops: PulseShop[]) {
  return reconcile397({ shops, entries: [], snapshot: null, goal: null })
}
const clean = run(shop)
if (clean.length !== 1 || clean[0].amount !== null || !clean[0].detail.includes('источниках: 1;') ||
    !clean[0].detail.includes('Полнота не подтверждена')) throw Error('Вложенные итоги')
const row = { sku: '001', realization: '10', realizationLabel: 'Продажи', missing: ['акт приёмки'] }
const partial = { ...shop, partial: { period: periods[1], rows: [row, { ...row, sku: '1' }] } }
const summary = run(partial)[0]
if (summary.status !== 'hold' || !summary.action.includes('акт приёмки') ||
    !summary.detail.includes('источниках: 2;')) throw Error('Пересечение SKU и ведущие нули')
const missing = { ...partial, forms: { [periods[0]]: ['Начисления Ozon'] } }
if (!run(missing)[0].action.includes(periods[1])) throw Error('Первое доказательство')
const conflict = { ...shop, id: 'B', lines: [line('ads:net', 101), line('ads:click', 100)] }
const lines = run(shop, conflict)
if (lines.length !== 3 || lines[2].amount !== 1n || lines[2].store !== 'B' ||
    lines[0].store !== 'A' || lines[1].status !== 'check') throw Error('Сверка по магазину')
const blocked = { ...shop, source350: [{ ...record, sku: '', status: 'hold', amount: null }] }
if (run(blocked)[0].action !== record.action) throw Error('Не передано требование источника')
const noRef = { ...shop, lines: [{ ...line('delivery', 50), ref: '' }] }
if (run(noRef)[0].status !== 'hold') throw Error('Нет ссылки')
