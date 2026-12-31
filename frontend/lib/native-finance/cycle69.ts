import type { Item68, Pick68 } from './input68'
import { formatDriverMoney as rub } from './money'
import { purchaseCap399 } from './links399'
import type { Insight } from './types250'

const key = (r: Item68 | Pick68) => JSON.stringify([r.store, r.sku])
const min = (a: bigint, b: bigint) => a < b ? a : b

function simulate(row: Item68 | undefined, pick: Pick68): Insight[] {
  const { store, sku, units, spend, gain } = pick
  const scope = { group: 'Капитал', store, sku }
  const hold = (detail: string): Insight[] => [{
    ...scope, title: 'Реинвестирование не рассчитано', status: 'hold', amount: null, detail,
    action: 'Сверьте товар, срок выплаты и остатки. Пересчитайте закупку.',
  }]
  if (!row) return hold('Нет однозначной связи товара с выбранной партией.')
  const { days, cost, net, qty } = row
  const cap = purchaseCap399(row)
  if (days === null || !Number.isSafeInteger(days) || days <= 0 || cap === null ||
      !qty || typeof cost !== 'bigint' || cost <= 0n || typeof net !== 'bigint' || net <= 0n) {
    return hold('Нужны срок до выплаты, выкупы, остатки, положительные себестоимость и вклад.')
  }
  const demand = BigInt(qty)
  if (!Number.isSafeInteger(units) || units <= 0 || units > cap || spend !== cost * BigInt(units) ||
      gain !== net * BigInt(units) / demand || gain <= 0n) {
    return hold('Количество, затраты или вклад партии не совпадают с текущим расчётом.')
  }

  // Each SKU retains its own principal, gains and unspent kopecks.
  let cash = spend, sold = 0n, cycles = 0, next = days
  return [30, 60, 90].map((horizon): Insight => {
    let remaining = horizon === 30 ? BigInt(cap) : demand
    while (next <= horizon && remaining > 0n) {
      const batch = min(cash / cost, remaining)
      cash += net * batch / demand
      sold += batch
      remaining -= batch
      cycles++
      next += days
    }
    if (remaining === 0n) next = horizon + days
    const earned = cash - spend
    return {
      ...scope, title: `Реинвестирование за ${horizon} дней`, status: 'model', amount: earned,
      detail: `Выплата через ${days} дн. Завершено циклов: ${cycles}, выкуплено ${sold} шт. ` +
        `Вклад нарастающим итогом ${rub(earned)} при начальных ${rub(spend)}. Горизонты не складывайте.`,
      action: `Проверьте допущения: до ${qty} выкупов за 30 дней, прежние затраты и вклад на единицу. ` +
        'После выплаты вся сумма идёт на целые единицы этого SKU. Это не прогноз.',
    }
  })
}

export function cycle69(rows: Item68[], picks: Pick68[]): Insight[] {
  const index = new Map<string, Item68 | undefined>()
  for (const row of rows) index.set(key(row), index.has(key(row)) ? undefined : row)
  const selected = new Map<string, Pick68>()
  for (const pick of picks) {
    const id = key(pick)
    if (selected.has(id)) index.set(id, undefined)
    selected.set(id, pick)
  }
  return Array.from(selected, ([id, pick]) => simulate(index.get(id), pick)).flat()
}
