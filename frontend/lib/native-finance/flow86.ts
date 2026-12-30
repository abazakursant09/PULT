import { allocate86 } from './allocate86'
import { days86 } from './days86'
import { net86 } from './net86'
import type { Cycle86, Policy86, Result86, Shock86, Trade86 } from './types86'

export function flow86(lots: Cycle86[], cash: bigint, horizon: number, shock: Shock86,
  policy: Policy86, reinvest: boolean): Result86 {
  if (cash < 0n || !Number.isSafeInteger(horizon) || horizon < 0)
    throw Error('Проверьте начальную сумму и горизонт расчёта.')
  const first = new Set(lots.map(lot => lot.id))
  if (first.size !== lots.length || lots.some(lot => !lot.id.trim() || lot.cost <= 0n))
    throw Error('Нужны уникальные товары и положительная закупочная цена.')

  const active = new Map<string, Trade86>()
  const trades: Trade86[] = []
  let spent = 0n, gain = 0n, day = 0
  while (day < horizon) {
    if ((day === 0 || reinvest) && cash > 0n) {
      const available = lots.filter(lot => !active.has(lot.id))
      const picks = allocate86(available, cash, horizon - day, new Set(first), shock, policy)
      if (picks.length !== available.length) throw Error('Размер плана не совпадает с числом товаров.')
      for (const [i, n] of picks.entries()) {
        if (n === 0) continue
        const lot = available[i]
        const { id } = lot
        if (active.has(id) || !Number.isSafeInteger(n) || n < 0 || n > lot.max)
          throw Error('Некорректное количество или повторная закупка занятого товара.')
        const spend = lot.cost * BigInt(n)
        if (spend > cash) throw Error('На закупку не хватает свободных денег.')
        const dates = days86(lot, n, first.has(id), shock)
        const unit = net86(lot, shock)
        if (!dates || unit === null || unit <= 0n || !Number.isSafeInteger(dates.sale) ||
            !Number.isSafeInteger(dates.paid) || dates.sale < 0 || dates.paid < dates.sale ||
            dates.paid <= 0 || dates.paid > horizon - day) continue
        const trade: Trade86 = { id, n, order: day, sale: day + dates.sale, paid: day + dates.paid,
          spend, gain: unit * BigInt(n) }
        cash -= spend
        spent += spend
        trades.push(trade)
        active.set(id, trade)
        first.delete(id)
      }
    }
    if (!active.size) break
    let next = horizon
    for (const trade of active.values()) next = Math.min(next, trade.paid)
    if (next <= day) throw Error('Дата выплаты не продвигает расчёт.')
    day = next
    // Settle the entire day before allocating again, including payments on the horizon.
    for (const [id, trade] of active) {
      if (trade.paid !== day) continue
      cash += trade.spend + trade.gain
      gain += trade.gain
      active.delete(id)
    }
  }
  return { policy, cash, gain, spent, trades }
}
