import { partial61 } from './partial61'
import type { PulseLine, PulseShop } from './types'

const periods = ['2026-02-01/2026-02-28', '2026-03-01/2026-03-31']
function line(key: string, before: number, after: number): PulseLine {
  return { key, before, after, title: key, ref: 'Строка ' + key, times: 1, basis: ['matched', 28],
    points: [{ period: periods[1], before, after }] }
}
const d = line('delivery', 10000, 12000)
const a = line('ads:net', 3000, 2500)
const shop: PulseShop = { id: 'A', market: 'ozon', label: 'Пример', revision: 'v', periods,
  lines: [d, a, line('ads:detail', 100, 50000)], count: 2, suggestions: {} }
function run(...shops: PulseShop[]) {
  return partial61({ shops, entries: [], snapshot: null, goal: null })
}
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const second = { ...shop, id: 'B', lines: [line('delivery', 500, 0), line('ads:net', 0, 0)] }
const rows = run(shop, second)
check(rows.length === 2 && rows[0].store === 'A' && rows[0].amount === 1500n, 'Итог без повторного учёта деталей')
check(rows[0].status === 'fact' && ['130,00', '145,00', '+15,00', 'первые 28', 'не прибыль']
  .every(s => rows[0].detail.includes(s)), 'Недостаточно пояснений к сумме')
check(rows[1].store === 'B' && rows[1].amount === -500n, 'Отдельный магазин и подтверждённый ноль')
for (const lines of [[], [a], [d, shop.lines[2]], [a, a, d], [d, d, a],
  [d, { ...a, basis: ['matched', 27] }], [d, { ...a, ref: '' }], [d, { ...a, after: 10 }],
  [d, line('ads:net', 1.1, 0)], [d, line('ads:net', 0, -1)]]) {
  const [held] = run({ ...shop, lines })
  check(held.status === 'hold' && held.amount === null, 'Неполный или противоречивый итог')
}
check(run(shop, shop)[0].status === 'hold', 'Повтор магазина')
const max = Number.MAX_SAFE_INTEGER
const full = { ...shop, periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
  lines: ['delivery', 'ads:net'].map(key => ({ ...line(key, 0, max), points: [], basis: [] })) }
check(run(full)[0].amount === BigInt(max) * 2n, 'Сложение без потери копеек')
check(run({ ...full, periods: [periods[0], periods[0]] })[0].status === 'hold', 'Пересечение дат')
