import type { Event234 } from './types234'

function safe(value: number): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error('Сумма в копейках должна быть целой и в безопасном диапазоне.')
  }
  return value
}

// The calendar already includes the purchase plan. Stock is valued at cost, not profit.
export function balance(opening: number, inventory: number | null, events: Event234[]): {
  incoming: number; outgoing: number; projected: number; withStock: number | null
} {
  if (safe(opening) < 0 || (inventory !== null && safe(inventory) < 0)) {
    throw new Error('Начальный остаток и стоимость запасов не могут быть отрицательными.')
  }
  if (!Array.isArray(events)) throw new Error('Ожидается список платежей.')
  let incoming = 0
  let outgoing = 0
  const seen = new Set<string>()
  for (const event of events) {
    if (!event || typeof event.id !== 'string' || !event.id || event.id.trim() !== event.id ||
        typeof event.label !== 'string' || !event.label.trim() ||
        (event.kind !== 'receipt' && event.kind !== 'bill') || safe(event.amount) <= 0) {
      throw new Error('Проверьте идентификатор, описание, вид и положительную сумму платежа.')
    }
    const { date, id, amount } = event
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date.startsWith('0000-') ||
        !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
      throw new Error('Укажите существующую дату платежа в формате ГГГГ-ММ-ДД.')
    }
    if (seen.has(id)) throw new Error('Повтор идентификатора платежа.')
    seen.add(id)
    if (event.kind === 'receipt') incoming = safe(incoming + amount)
    else outgoing = safe(outgoing + amount)
  }
  // Net the two nonnegative totals first to avoid an unsafe intermediate sum.
  const projected = safe(opening + (incoming - outgoing))
  const withStock = inventory === null ? null : safe(projected + inventory)
  return { incoming, outgoing, projected, withStock }
}
