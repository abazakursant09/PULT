import type { Decision79, Plan79 } from './business79'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

const margin = (row: Decision79) => BigInt(row.net) - BigInt(row.cost)
const need = (row: Decision79) => Math.max(0, row.forecast - row.stock)

export function share79(plan: Plan79, rows: Decision79[]): Decision79[] {
  const left = new Map(Object.entries(plan.pool))
  const result = rows.map(row => ({ ...row, shared: 0 }))
  const queue = result.filter(row => margin(row) > 0n && need(row) > 0)
  queue.sort((a, b) => {
    const diff = margin(b) - margin(a)
    return diff > 0n ? 1 : diff < 0n ? -1 : a.store.localeCompare(b.store) || a.sku.localeCompare(b.sku)
  })
  for (const row of queue) {
    const available = left.get(row.product) ?? 0
    row.shared = Math.min(available, need(row))
    left.set(row.product, available - row.shared)
  }
  return result
}

function source(values: string[]) {
  const refs = [...new Set(values.map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

export function pool79(plan: Plan79, rows: Decision79[]): Insight[] {
  if (!plan.lanes.length || !rows.length) return []
  const scope = { store: plan.lanes[0].store, group: 'Разбор' }
  const refs = source(rows.flatMap(r => r.refs))
  const left = new Map(Object.entries(plan.pool))
  const total = [...left.values()].reduce((sum, n) => sum + BigInt(n), 0n)
  let used = 0n, gain = 0n
  const lines: Insight[] = []
  for (const row of rows) {
    const { store, sku, product, market, forecast, stock, shared, buy } = row
    const available = left.get(product) ?? 0
    const unit = margin(row)
    if (!Number.isSafeInteger(shared) || shared < 0 || shared > available || shared > need(row) ||
        (shared > 0 && unit <= 0n)) {
      return [{ ...scope, status: 'hold', amount: null, title: 'Проверьте общий склад',
        detail: 'Не сходится распределение товара ' + product + '.' + refs,
        action: 'Сверьте остаток, спрос и вклад на штуку. Пересчитайте распределение.' }]
    }
    left.set(product, available - shared)
    used += BigInt(shared)
    const amount = unit * BigInt(shared)
    gain += amount
    const gap = Math.max(0, need(row) - shared - buy)
    lines.push({ ...scope, store, sku, status: 'model', amount,
      title: market + ' · ' + sku + ' · с общего склада ' + shared + ' шт.',
      detail: 'Товар ' + product + '. Прогноз: ' + forecast + ', на месте: ' + stock +
        ', со склада: ' + shared + ', закупка: ' + buy + ', не покрыто: ' + gap + ' шт. ' +
        'Вклад на штуку: ' + rub(unit) + '. От общего склада: ' + rub(amount) + '.' + source(row.refs),
      action: shared ? 'Подтвердите перемещение до закупки. Не заказывайте эти единицы повторно.' :
        unit <= 0n ? 'Вклад неположительный. Проверьте цену и затраты.' :
        need(row) ? 'Сверьте оставшуюся потребность с планом закупки.' : 'Местного запаса достаточно.' })
  }
  return [{ ...scope, status: 'model', amount: gain, title: 'Общий склад · распределено ' + used + ' из ' + total + ' шт.',
    detail: 'Осталось на складе: ' + (total - used) + ' шт. Вклад при продаже распределённых единиц: ' +
      rub(gain) + '. Местные остатки и новые закупки в сумму не входят.' + refs,
    action: 'Сначала сверяйте перемещения по коду товара. Вклад строк уже учтён в итоге.' }, ...lines]
}
