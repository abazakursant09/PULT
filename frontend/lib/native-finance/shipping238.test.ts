import { shipping } from './shipping238'
import type { ProfitPeriod, ProfitSku, PulseShop } from './types'

const a: ProfitPeriod = { sales: 500, refunds: 0, fee: 10, delivery: 100, ads: 0,
  other: 0, qty: 3, previous: 0, current: 0 }
const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [a, { ...a, qty: 4, delivery: 160 }] }
const shop: PulseShop = {
  id: '1', label: 'Тест', market: 'ozon', revision: '1', suggestions: {}, count: 2,
  periods: ['2025-02-01/2025-02-28', '2025-03-01/2025-03-31'],
  lines: [{ key: 'delivery', title: 'Доставка', before: 280, after: 330, ref: 'Строка 8',
    times: 1, basis: [], points: [] }],
}
const fewer: ProfitSku = { ...item, sku: '002', pair: [a, { ...a, qty: 2, delivery: 110 }] }
const rows = shipping({ ...shop, profitBasis: [item, fewer] }, [])
if (rows.length !== 2 || rows[0].amount !== 60 || !rows[0].detail.includes('0,33 ₽') ||
    !rows[0].detail.includes('0,27 ₽') || !rows[0].ref.includes('001') || rows[0].id === rows[1].id) {
  throw new Error('Неверная разбивка по SKU или повтор общего итога.')
}
if (!rows[1].detail.includes('−0,33 ₽') || !rows[1].detail.includes('0,43 ₽') ||
    rows.some(r => r.kind !== 'shipping' || r.level !== 'change' || !r.detail.includes('Сверьте'))) {
  throw new Error('Снижение объёма не должно скрывать рост расходов на единицу.')
}
const zero: ProfitSku = { ...item, pair: [{ ...a, qty: 0 }, item.pair[1]] }
if (!shipping({ ...shop, profitBasis: [zero] }, [])[0].detail.includes('Недостаточно')) {
  throw new Error('Нельзя вычислять удельные расходы без количества.')
}
const unchanged: ProfitSku = { ...item, pair: [a, a] }
if (shipping({ ...shop, profitBasis: [unchanged] }, []).length) {
  throw new Error('При наличии детализации не использовать общий итог.')
}
const [total] = shipping(shop, [])
if (total.amount !== 20 || total.sku !== null || !total.ref.includes('Строка 8')) {
  throw new Error('Нужно сравнить расходы за одинаковое число дней и сохранить источник.')
}
if (shipping({ ...shop, lines: [{ ...shop.lines[0], after: 310 }] }, []).length) {
  throw new Error('Более длинный месяц сам по себе не означает рост расходов в день.')
}
