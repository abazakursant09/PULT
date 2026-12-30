import type { Item68 } from './input68'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

function count(value: number | null): value is number {
  return value !== null && Number.isSafeInteger(value) && value >= 0
}

export function cap68({ qty, stock, incoming }: Item68): number | null {
  if (!count(qty) || !count(stock) || !count(incoming)) return null
  return Math.max(0, qty - stock - incoming)
}

export function stock68(rows: Item68[]): Insight[] {
  return rows.map((row): Insight => {
    const { store, sku, qty, stock, incoming, cost, period } = row
    const scope = { group: 'Закупки', store, sku }
    const cap = cap68(row)
    if (cap === null || qty === null || stock === null || incoming === null) {
      const missing = [!count(qty) && 'выкупы', !count(stock) && 'остаток', !count(incoming) && 'товар в пути']
        .filter(Boolean).join(', ')
      return { ...scope, status: 'hold', amount: null, title: 'Лимит закупки не рассчитан',
        detail: `${period}: проверьте ${missing}.`,
        action: 'Укажите количество в штуках. Если поставок нет, укажите ноль.' }
    }
    const excess = BigInt(stock) + BigInt(incoming) - BigInt(qty)
    const evidence = `${period}: выкуплено ${qty} шт., на складе ${stock}, в пути ${incoming}.`
    if (excess > 0n) {
      const value = typeof cost === 'bigint' && cost >= 0n ? cost * excess : null
      return { ...scope, status: 'check', amount: value, title: 'Риск затоваривания',
        detail: `${evidence} При повторе спроса останется ${excess} шт. ` +
          (value === null ? 'Себестоимость не подтверждена.' : `По себестоимости это ${rub(value)}, не убыток.`),
        action: 'Приостановите новую закупку. Сверьте сроки прихода и спрос перед следующей поставкой.' }
    }
    return { ...scope, status: 'model', amount: null,
      title: cap ? `Лимит пополнения: ${cap} шт.` : 'Запас покрывает выкупы периода',
      detail: `${evidence} Ориентир при том же спросе, не прогноз.`,
      action: !cap ? 'Не заказывайте дополнительно без роста спроса.'
        : row.net === null || row.net <= 0n ? 'До закупки подтвердите положительный вклад товара.'
          : 'Сверьте бюджет и даты поставок. Не превышайте лимит пополнения.' }
  })
}
