import type { Input67 } from './input67'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

const ceil = (n: bigint, d: bigint) => n > 0n ? (n + d - 1n) / d : 0n

function testPrice(row: Input67): Insight {
  const { store, sku, period, net, qty, sales, cost } = row
  const scope = { group: 'План', store, sku }
  const hold = (detail: string): Insight => ({
    ...scope, status: 'hold', title: 'Тест цены не рассчитан', amount: null, detail,
    action: 'Сверьте продажи, выкупы, удержания и себестоимость за один период.',
  })
  if (row.missing.length || typeof net !== 'bigint' || typeof cost !== 'bigint' || cost < 0n ||
      typeof sales !== 'bigint' || sales <= 0n || qty === null || !Number.isSafeInteger(qty) || qty <= 0) {
    return hold(row.missing.length ? 'Не хватает данных: ' + row.missing.join('; ') : 'Нет полной базы для цены за единицу.')
  }
  const units = BigInt(qty)
  // net already includes all charges. Only the cost of goods varies with units.
  const fixed = sales - cost * units - net
  if (fixed < 0n) return hold('Начисления превышают продажи. Отделите компенсации от выручки.')
  const price = net < 0n ? ceil(sales - net, units) : ceil(sales * 105n, units * 100n)
  const margin = price - cost
  if (margin <= 0n) return hold('При такой цене каждый выкуп не даёт положительного вклада до общих расходов.')
  const projected = margin * units - fixed
  const keep = ceil(fixed + net, margin)
  const target = net < 0n ? ceil(fixed, margin) : keep
  const lost = units - keep
  const bps = lost * 10_000n / units
  const pct = `${bps / 100n},${String(bps % 100n).padStart(2, '0')}%`
  return {
    ...scope, status: 'model', amount: price,
    title: net < 0n ? 'Тест цены для выхода в ноль' : 'Тест цены +5%',
    detail: `${period}: цена ${rub(price)}/шт. При ${qty} выкупах вклад ${rub(net)} → ${rub(projected)}. ` +
      `Для сохранения вклада — от ${keep} шт., допустимое снижение на ${lost} шт. (${pct}).` +
      (net < 0n ? ` Для выхода в ноль — от ${target} шт., запас ${units - target} шт.` : ''),
    action: `Проверьте за равный период: минимум ${target} шт. Все расходы, кроме себестоимости, фиксированы в сумме. Это не прогноз спроса.`,
  }
}

export function price67(rows: Input67[]): Insight[] {
  return rows.map(testPrice)
}
