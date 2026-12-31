import { flow86 } from './flow86'
import type { Cycle86, Shock86 } from './types86'

const shock: Shock86 = { drop: 0, delay: 0, freight: 0, returns: 0 }
const a: Cycle86 = { id: 'A', cost: 100n, gain: 20n, max: 1, stock: 0,
  demand: 1, days: 1, lead: 0, lag: 0, shipping: 10n }
const b = { ...a, id: 'B' }
const c = { ...a, id: 'C', cost: 240n, gain: 70n }
const grouped = flow86([a, b, c], 200n, 2, shock, 'gain', true)
const last = grouped.trades[2]
if (grouped.trades.length !== 3 || last.id !== 'C' || last.order !== 1 || last.paid !== 2 ||
    grouped.spent !== 440n || grouped.gain !== 110n || grouped.cash !== 310n)
  throw Error('Сначала обе выплаты, затем покупка на все 240 копеек')

const once = flow86([a, b, c], 200n, 10, shock, 'gain', false)
if (once.spent !== 200n || once.cash !== 240n || once.gain !== 40n ||
    once.trades.some(t => t.order !== 0)) throw Error('Без повторных закупок')

const stocked = { ...a, stock: 2 }
const cycles = flow86([stocked], 100n, 5, shock, 'roi', true)
if (cycles.trades.map(t => t.paid).join() !== '3,4,5' || cycles.gain !== 60n ||
    cycles.cash !== 160n || stocked.stock !== 2) throw Error('Остаток влияет только на первый срок, не на прибыль')

const staggered = flow86([{ ...a, lag: 2 }, b], 500n, 3, shock, 'speed', true)
if (staggered.trades.map(t => t.id).join() !== 'A,B,B,B' || staggered.cash !== 580n ||
    staggered.trades[0].sale !== 1 || staggered.trades[0].paid !== 3)
  throw Error('Нельзя запускать вторую партию до полной выплаты')
const batch = flow86([{ ...a, max: 5 }], 500n, 3, shock, 'roi', true)
if (batch.trades.length !== 1 || batch.trades[0].n !== 3 || batch.spent !== 300n || batch.gain !== 60n)
  throw Error('Размер партии ограничен горизонтом')
for (const r of [flow86([a], 99n, 4, shock, 'roi', true), flow86([a], 100n, 0, shock, 'roi', true),
  flow86([a], 100n, 1, { ...shock, delay: 1 }, 'roi', true),
  flow86([a], 100n, 2, { ...shock, drop: 100 }, 'roi', true)]) {
  if (r.trades.length || r.spent || r.gain) throw Error('Нет допустимых сделок')
}
let rejected = false
try { flow86([a, a], 200n, 3, shock, 'roi', true) } catch { rejected = true }
if (!rejected) throw Error('Повтор SKU')
