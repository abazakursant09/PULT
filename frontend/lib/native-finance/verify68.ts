import type { Item68, Saved68 } from './input68'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

function window68(period: string) {
  if (!/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(period)) return null
  const [start, end] = period.split('/')
  const a = Date.parse(start), b = Date.parse(end)
  if (!(a <= b) || new Date(a).toISOString().slice(0, 10) !== start ||
      new Date(b).toISOString().slice(0, 10) !== end) return null
  return { start: a, end: b }
}

export function verify68(rows: Item68[], saved: Saved68[]): Insight[] {
  const plans = new Map<string, Saved68>()
  const conflicts = new Set<string>()
  for (const plan of saved) {
    const key = JSON.stringify([plan.store, plan.sku, plan.period])
    const old = plans.get(key)
    if (!old) plans.set(key, plan)
    else if (old.units !== plan.units || old.cost !== plan.cost ||
             old.spend !== plan.spend || old.gain !== plan.gain) conflicts.add(key)
  }

  return Array.from(plans, ([key, plan]): Insight => {
    const { store, sku, period, units, cost, gain } = plan
    const scope = { store, sku, group: 'Разбор' }
    const hold = (detail: string, action: string): Insight => ({
      ...scope, title: 'План SKU не сверен', status: 'hold', amount: null, detail, action,
    })
    const prior = window68(period)
    if (conflicts.has(key) || !store.trim() || !sku.trim() || !prior ||
        !Number.isSafeInteger(units) || units <= 0 || typeof cost !== 'bigint' || cost < 0n ||
        typeof gain !== 'bigint' || plan.spend !== BigInt(units) * cost)
      return hold('Сохранённый план неполон или противоречив.', 'Сверьте период, цену и количество в плане.')

    const matches = rows.filter(row => {
      if (row.store !== store || row.sku !== sku) return false
      const next = window68(row.period)
      return next && next.start === prior.end + 86400000 &&
        next.end - next.start === prior.end - prior.start
    })
    if (!matches.length)
      return hold('План за ' + period + ': нет сопоставимой выгрузки.',
        'Загрузите XLSX этого магазина и SKU за следующий период той же длины без пропусков.')
    if (matches.length !== 1)
      return hold('Несколько строк за одно окно проверки.', 'Сверьте дубли SKU и оставьте одну подтверждённую строку.')

    const row = matches[0]
    if (row.cost !== cost || row.qty !== units)
      return hold('Цена закупки или количество не совпадают с планом.',
        'Сверьте себестоимость ' + rub(cost) + ' за штуку и чистые продажи ' + units + ' шт.')
    if (typeof row.net !== 'bigint' || row.missing.length)
      return hold('Вклад SKU не подтверждён.', 'Проверьте: ' + (row.missing.join(', ') || 'расходы и себестоимость') + '.')

    const gap = row.net - gain
    return { ...scope, title: 'План и факт по SKU · ' + sku, status: 'fact', amount: gap,
      detail: period + ' → ' + row.period + ' · ' + units + ' шт. по ' + rub(cost) +
        '. План вклада: ' + rub(gain) + ', факт: ' + rub(row.net) + ', отклонение: ' + rub(gap, true) +
        '. Партия не подтверждена: это результат SKU, не эффект закупки.',
      action: 'Сверьте продажи с документами приёмки и номером партии.' }
  })
}
