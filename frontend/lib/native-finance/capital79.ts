import type { Decision79, Plan79 } from './business79'
import { safe79 } from './cash79'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

const margin = (r: Decision79) => BigInt(r.net) - BigInt(r.cost)
const cap = (r: Decision79) => r.net > r.cost
  ? Math.min(r.capacity, Math.max(0, r.forecast - r.stock - r.shared)) : 0
const spend = (r: Decision79) => BigInt(r.buy) * BigInt(r.cost)
const gain = (r: Decision79) => BigInt(r.buy) * margin(r)
const compare = (a: bigint, b: bigint) => a < b ? -1 : a > b ? 1 : 0

export function invest79(plan: Plan79, rows: Decision79[]): Decision79[] {
  const budget = BigInt(plan.budget)
  const trial = rows.map(r => ({ ...r, buy: 0 }))
  const choices = trial.map(r => ({ r, price: BigInt(r.cost), profit: margin(r), max: cap(r) }))
    .filter(c => c.max > 0 && c.price <= budget)
    .sort((a, b) => compare(b.profit * a.price, a.profit * b.price) ||
      compare(b.profit, a.profit) || a.r.pay.localeCompare(b.r.pay))
  const fits = (cash: bigint, price: bigint, max: number) =>
    price === 0n ? max : Math.min(max, Number(cash / price))
  let best = trial.map(r => ({ ...r }))
  let bestProfit = 0n, bestCost = 0n
  function consider(cost: bigint, profit: bigint) {
    if (profit < bestProfit || (profit === bestProfit && cost >= bestCost)) return
    if (!safe79(plan, trial)) return
    bestProfit = profit
    bestCost = cost
    best = trial.map(r => ({ ...r }))
  }

  // Different payment dates can make equally priced allocations non-equivalent.
  const variants = choices.reduce((n, c) => n * (1 + fits(budget, c.price, c.max)), 1)
  if (variants <= 20000) {
    function search(i: number, cost: bigint, profit: bigint) {
      if (i === choices.length) return consider(cost, profit)
      const { r, price, max, profit: unit } = choices[i]
      for (let n = fits(budget - cost, price, max); n >= 0; n--) {
        r.buy = n
        search(i + 1, cost + BigInt(n) * price, profit + BigInt(n) * unit)
      }
    }
    search(0, 0n, 0n)
  } else {
    // Large plans: compare yield, unit margin and latest payment priorities.
    for (const order of [choices, [...choices].sort((a, b) => compare(b.profit, a.profit)),
      [...choices].sort((a, b) => b.r.pay.localeCompare(a.r.pay))]) {
      for (const r of trial) r.buy = 0
      let cost = 0n, profit = 0n
      for (const { r, price, max } of order) {
        let low = 0, high = fits(budget - cost, price, max)
        if (!high) continue
        r.buy = high
        if (!safe79(plan, trial)) {
          high--
          while (low < high) {
            r.buy = low + Math.ceil((high - low) / 2)
            if (safe79(plan, trial)) low = r.buy
            else high = r.buy - 1
          }
          r.buy = low
        }
        cost += spend(r)
        profit += gain(r)
      }
      consider(cost, profit)
    }
  }
  return best
}

function source(rows: Decision79[]) {
  const refs = [...new Set(rows.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
  return refs.length ? ' Источник: ' + refs.join('; ') : ''
}

export function capital79(plan: Plan79, rows: Decision79[]): Insight[] {
  if (!plan.lanes.length) return []
  const scope = { store: plan.lanes[0].store, group: 'Разбор' }
  const selected = rows.filter(r => r.buy > 0)
  const budget = BigInt(plan.budget)
  const spent = selected.reduce((sum, r) => sum + spend(r), 0n)
  const profit = selected.reduce((sum, r) => sum + gain(r), 0n)
  const invalid = rows.some(r => !Number.isSafeInteger(r.buy) || r.buy < 0 || r.buy > cap(r))
  const safe = !invalid && safe79(plan, rows)
  if (!safe || spent > budget || !selected.length) {
    const detail = invalid ? 'Объём или прибыль не соответствуют условиям закупки.'
      : spent > budget ? 'Превышен общий бюджет площадок.'
      : !safe ? 'По календарю не хватает денег для сохранения резерва.'
      : 'Нет подходящей закупки с положительной прибылью.'
    return [{ ...scope, title: 'Закупка отложена', status: 'hold', amount: null,
      detail: detail + source(rows), action: 'Сверьте остатки, лимиты поставщиков и даты платежей.' }]
  }
  return [{ ...scope, title: 'Общий бюджет площадок', status: 'model', amount: profit,
    detail: 'Бюджет ' + rub(budget) + ', закупка ' + rub(spent) + ', остаток ' + rub(budget - spent) +
      '. При продаже всей закупки прибыль ' + rub(profit) + '.' + source(selected),
    action: 'Не складывайте итог со строками. Для больших наборов подбор приближённый.' },
    ...selected.map((r): Insight => ({
      store: r.store, sku: r.sku, group: 'Разбор', status: 'model', amount: gain(r),
      title: r.market + ' · закупить ' + r.buy + ' шт.',
      detail: 'Прогноз: ' + r.forecast + ' шт., в наличии: ' + r.stock + ', из общего запаса: ' + r.shared +
        '. Закупка: ' + rub(spend(r)) + '. При продаже всей партии прибыль ' + rub(gain(r)) + '.' + source([r]),
      action: 'До заказа подтвердите спрос и дату оплаты поставщику: ' + r.pay + '.',
    }))]
}
