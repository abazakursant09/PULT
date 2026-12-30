import { remaining } from './remaining229'
import type { Input } from './types228'
import type { Live } from './types229'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(fn: () => unknown) {
  try { fn() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const rate = { supplier: 'А', article: '001', unit: 'шт', price: 100, minimum: 1, ref: 'Прайс' }
const part = { market: 'ozon', store: '1', sku: '01', qty: 5, net: 500, target: 400 }
const input: Input = {
  budget: 5000, rates: [rate],
  terms: { А: { minimum: 0, freight: 0, free: null, enabled: true } },
  needs: [{
    product: 'Товар', unit: 'шт', qty: 8,
    parts: [part, { ...part, sku: '02', qty: 3, net: 400, target: 100 }],
    offers: [{ supplier: 'А', article: '001', qty: 2, defects: 0, available: 5,
      confirmed: true, packing: 0 }],
  }],
}
function live(qty: number, closed: string | null): Live {
  const line = { ...rate, product: 'Товар', qty, good: qty, goods: qty * rate.price, packing: 0 }
  return {
    order: { name: 'А', lines: [line], goods: line.goods, packing: 0, shipping: 0 },
    date: '2025-01-01', due: null, closed, paid: 0, received: [2], bad: [1],
  }
}
const rows = [live(2, '2025-01-02'), live(4, null)]
const cover = { product: 'Товар', unit: 'шт', accepted: 2, transit: 2 }
const before = JSON.stringify([input, rows, cover])
const result = remaining(input, rows, [cover])
const need = result.needs[0]
check(need.qty === 4 && need.parts.length === 1 && need.parts[0].sku === '01' &&
  need.parts[0].qty === 4, 'Сначала покрывается максимальная разница выручки и цели.')
check(need.offers[0].available === 2, 'Закрытые заказы тоже расходуют партии.')
check(result.budget === input.budget, 'Бюджет не должен меняться.')
result.rates[0].price = 1
result.terms.А.enabled = false
check(JSON.stringify([input, rows, cover]) === before, 'Исходные данные изменены.')
check(remaining(input, [], [cover, cover]).needs.length === 0, 'Полностью покрытый товар остался.')
check(remaining(input, [], [{ ...cover, unit: 'кг' }]).needs[0].qty === 8, 'Смешаны единицы.')
check(remaining(input, [], [{ ...cover, product: 'Другой' }]).needs[0].qty === 8, 'Смешаны товары.')
rejects(() => remaining(input, [live(3, '2025-01-02'), live(3, null)], [cover, cover]))
rejects(() => remaining(input, rows, [{ ...cover, transit: -1 }]))
rejects(() => remaining(input, rows, [{ ...cover, accepted: Number.MAX_SAFE_INTEGER }]))
