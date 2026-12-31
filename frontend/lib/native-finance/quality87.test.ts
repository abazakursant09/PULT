import type { Econ82 } from './economy82'
import { quality87 } from './quality87'

const row: Econ82 = { sku: '001', period: '2026-04-01/2026-04-30', barcode: null, pack: null,
  name: null, qty: 3, stock: null, sales: 10000, net: 8000, profit: 1000, cogs: 6900, extra: 100,
  unit: 2300, commission: 500, logistics: 700, ads: 300, storage: 100, other: 0, refunds: 400,
  reason: '', missing: [], refs: ['Акт'] }
function valid(change: Partial<Econ82>) {
  const result = quality87({ ...row, ...change })
  if (typeof result === 'string') throw Error(result)
  return result
}
const full = valid({})
if (full.unit !== 333n || full.gaps.length || !full.note.includes('Раскрыто: 20,00 ₽'))
  throw Error('Расшифровка не вычитается из вклада второй раз')
if (valid({ extra: 1101, profit: -1 }).unit !== -1n ||
    valid({ extra: 1103, profit: -3 }).unit !== -1n ||
    valid({ extra: 1104, profit: -4 }).unit !== -2n) throw Error('Округление вниз отрицательного вклада')
const partial = valid({ storage: null, other: null, refunds: null })
if (partial.unit !== 333n || !['Хранение', 'Прочие', 'Возвраты', '5,00 ₽']
    .every(s => partial.gaps.join('; ').includes(s))) throw Error('Нераскрытые удержания')
if (!valid({ sales: null }).gaps.length || !valid({ sales: 9999 }).gaps.join().includes('−0,01 ₽') ||
    !valid({ other: null }).gaps.includes('Прочие')) throw Error('Знак остатка и неизвестные статьи')
if (valid({ net: 0, cogs: 0, extra: 0, profit: 0 }).unit !== 0n) throw Error('Подтверждённые нули')
for (const change of [{ qty: 0 }, { qty: null }, { qty: 1.5 }, { net: null }, { profit: null },
  { cogs: null }, { extra: null }, { profit: 1001 }, { refs: [] }, { refs: [' '] },
  { reason: 'Нет сверки' }, { commission: -1 }, { net: 2 ** 53 }]) {
  if (typeof quality87({ ...row, ...change }) !== 'string') throw Error('Нет подтверждения расчёта')
}
