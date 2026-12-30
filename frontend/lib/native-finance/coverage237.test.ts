import { coverage } from './coverage237'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'

const period: ProfitPeriod = { sales: 100, refunds: 0, fee: 10, delivery: 5, ads: 0, other: 0,
  qty: 1, previous: 0, current: 0 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [period, period] }
const shop: PulseShop = { id: '1', market: 'ozon', label: 'Тест', revision: '1', count: 2,
  periods: ['2024-02-28/2024-02-29', '2024-03-01/2024-03-02'], lines: [], suggestions: {},
  profitBasis: [item] }
const row: Row236 = { item, ready: true, before: 35n, after: 35n, cost: 50n }
if (coverage(shop, [row]).length) throw new Error('Полный расчёт вклада не требует дополнений.')

function gap(patch: Partial<PulseShop>, rows: Row236[], expected: RegExp) {
  const notes = coverage({ ...shop, ...patch }, rows)
  if (!notes.some(note => expected.test(note))) throw new Error('Нет подсказки: ' + expected)
}
gap({ periods: [shop.periods[0]] }, [row], /период/)
gap({ periods: [shop.periods[0], shop.periods[0]] }, [row], /период/)
gap({ profitBasis: null }, [], /детализацию/)
gap({}, [], /001/)
gap({}, [{ ...row, item: { ...item } }], /текущим отчётом/)
gap({}, [{ ...row, ready: false }], /пересчитайте/)
gap({}, [{ ...row, cost: null }], /себестоимость/)
gap({}, [row, row], /повтор/)
gap({ profitBasis: [item, { ...item }] }, [row], /дубли/)
const direct = { ...item, direct: true }
gap({ profitBasis: [direct] }, [{ ...row, item: direct }], /прямые/)
gap({ partial: { period: shop.periods[1], rows: [{ sku: '002', realization: '100',
  realizationLabel: 'Продажи', missing: ['Комиссия'] }] } }, [row], /002.*Комиссия/)
