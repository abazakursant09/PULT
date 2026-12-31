import type { Row81 } from './native81'
import type { Insight } from './types250'

type Option = { store: string; sku: string; cost: number; gain: number; limit: number }
const identity = (s: string) => !!s && s.trim() === s
const valid = (n: number) => Number.isSafeInteger(n) && n >= 0

export function allocate81(options: Option[], budget: number): { store: string; sku: string; qty: number }[] {
  if (!valid(budget) || !budget) return []
  const seen = new Set<string>()
  for (const o of options) {
    const key = JSON.stringify([o.store, o.sku])
    if (!identity(o.store) || !identity(o.sku) || seen.has(key) || !valid(o.cost) || !o.cost ||
        !valid(o.limit) || !Number.isSafeInteger(o.gain)) return []
    seen.add(key)
  }
  const ranked = options.filter(o => o.gain > 0 && o.limit && o.cost <= budget).sort((a, b) => {
    const diff = BigInt(b.gain) * BigInt(a.cost) - BigInt(a.gain) * BigInt(b.cost)
    return diff < 0n ? -1 : diff > 0n ? 1 : a.store.localeCompare(b.store) || a.sku.localeCompare(b.sku)
  })

  // Start with a feasible allocation. Bound the improvement search for large catalogues.
  let cash = BigInt(budget), best = 0n
  let chosen = ranked.map(o => {
    const qty = Math.min(o.limit, Number(cash / BigInt(o.cost)))
    cash -= BigInt(qty) * BigInt(o.cost)
    best += BigInt(qty) * BigInt(o.gain)
    return qty
  })
  if (ranked.length <= 256 && chosen.some((qty, i) => qty < ranked[i].limit)) {
    const trial = ranked.map(() => 0)
    let steps = 100000
    function improve(i: number, left: bigint, value: bigint) {
      if (value > best) {
        best = value
        chosen = trial.slice()
      }
      const o = ranked[i]
      if (!o || value + left * BigInt(o.gain) / BigInt(o.cost) <= best) return
      const max = Math.min(o.limit, Number(left / BigInt(o.cost)))
      for (let q = max; q >= 0 && steps > 0; q--) {
        steps--
        trial[i] = q
        improve(i + 1, left - BigInt(q) * BigInt(o.cost), value + BigInt(q) * BigInt(o.gain))
      }
      trial[i] = 0
    }
    improve(0, BigInt(budget), 0n)
  }
  return ranked.map(({ store, sku }, i) => ({ store, sku, qty: chosen[i] })).filter(o => o.qty > 0)
}

const fields = ['qty', 'sales', 'net', 'ads', 'logistics', 'refunds', 'stock'] as const
const labels = ['Количество', 'Продажи', 'Начисления', 'Реклама', 'Логистика', 'Возвраты', 'Остатки']

export function scale81(rows: Row81[], store: string): Insight[] {
  const periods = new Map<string, Row81[]>()
  for (const row of rows) {
    const group = periods.get(row.period) ?? []
    group.push(row)
    periods.set(row.period, group)
  }
  return Array.from(periods, ([period, group]): Insight => {
    const scope = { store, group: 'Разбор', title: 'Покрытие ассортимента · ' + period, amount: null }
    const refs = [...new Set(group.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    if (!identity(store) || !period.trim() || new Set(group.map(r => r.sku)).size !== group.length ||
        group.some(r => !identity(r.sku) || !r.refs.some(s => s.trim())))
      return { ...scope, status: 'hold', detail: 'Не подтверждены уникальные строки SKU.' + source,
        action: 'Сверьте магазин, период, повторы SKU и ссылки на строки отчёта.' }

    const counts = fields.map(() => 0)
    let full = 0
    for (const row of group) {
      let complete = !row.missing.length
      fields.forEach((field, i) => {
        const value = row[field]
        if (value !== null && Number.isSafeInteger(value) && (field === 'net' || value >= 0)) counts[i]++
        else complete = false
      })
      if (complete) full++
    }
    const n = group.length
    const coverage = labels.map((label, i) => label + ': ' + counts[i] + '/' + n)
    coverage.push('Штрихкод: ' + group.filter(r => r.barcode?.trim()).length + '/' + n,
      'Упаковка: ' + group.filter(r => r.pack !== null && valid(r.pack) && r.pack > 0).length + '/' + n,
      'Название: ' + group.filter(r => r.name?.trim()).length + '/' + n)
    return { ...scope, status: full === n ? 'fact' : 'check',
      detail: 'Показатели без пропусков: ' + full + ' из ' + n + ' SKU выгрузки. ' +
        coverage.join('; ') + '. Начисления — не прибыль.' + source,
      action: 'Закупка не рассчитана. Сверьте цену закупки, прибыль на штуку, общий бюджет и лимиты SKU.' }
  })
}
