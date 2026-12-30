import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Supply77 } from './suppliers77'
import type { Insight } from './types250'

type Supplier = {
  name: string; capacity: bigint; units: bigint; good: bigint; extra: bigint; total: bigint
}

function min(a: bigint, b: bigint) { return a < b ? a : b }

function suppliers(items: Supply77[]) {
  const first = items[0]
  const lots = new Set<string>()
  const groups = new Map<string, Supplier>()
  for (const r of items) {
    const key = JSON.stringify([r.supplier, r.lot])
    if (!r.supplier.trim() || !r.lot.trim() || lots.has(key) || !r.refs.some(s => s.trim()) ||
        ![r.price, r.units, r.short, r.defects, r.freight, r.credit, r.loss, r.returns,
          r.budget, r.need, r.net, r.target, r.capacity].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !r.units || !r.price || r.short > r.units - r.defects || r.returns > r.units - r.short - r.defects ||
        r.budget !== first.budget || r.need !== first.need || r.net !== first.net || r.target !== first.target)
      return null
    lots.add(key)
    const s = groups.get(r.supplier) ?? { name: r.supplier, capacity: BigInt(r.capacity),
      units: 0n, good: 0n, extra: 0n, total: 0n }
    if (s.capacity !== BigInt(r.capacity)) return null
    const extra = BigInt(r.freight) - BigInt(r.credit) + BigInt(r.loss)
    s.units += BigInt(r.units)
    s.good += BigInt(r.units - r.short - r.defects)
    s.extra += extra
    s.total += BigInt(r.price) * BigInt(r.units) + extra
    groups.set(s.name, s)
  }
  return [...groups.values()]
}

export function order77(rows: Supply77[], store: string): Insight[] {
  const latest = new Map<string, Supply77[]>()
  for (const r of rows) {
    const items = latest.get(r.sku)
    if (!items || r.period > items[0].period) latest.set(r.sku, [r])
    else if (r.period === items[0].period) items.push(r)
  }
  return Array.from(latest, ([sku, items]): Insight => {
    const { period, budget, need, net, target } = items[0]
    const scope = { store, sku, group: 'Разбор', title: 'Следующая закупка · ' + sku }
    const refs = [...new Set(items.flatMap(r => r.refs).filter(s => s.trim()))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const choices = suppliers(items)
    if (!store.trim() || !sku.trim() || !period.trim() || !choices)
      return { ...scope, status: 'hold', amount: null, detail: 'Данные закупки не согласованы.' + source,
        action: 'Сверьте партии, лимиты поставщиков, бюджет и цель по SKU.' }

    // Каждая годная штука покрывает одну и ту же потребность. Дешёвые берём первыми.
    const eligible = choices.filter(s => s.good > 0n && s.capacity > 0n && s.total > 0n)
    eligible.sort((a, b) => {
      const diff = a.total * b.good - b.total * a.good
      return diff < 0n ? -1 : diff > 0n ? 1 : a.name.localeCompare(b.name)
    })
    const ceiling = BigInt(net) - BigInt(target)
    const lines: string[] = []
    let left = BigInt(need)
    // n/d — точная сумма всех выбранных долей партий, без округления по поставщикам.
    let n = 0n, d = 1n
    for (const s of eligible) {
      if (!left) break
      if (s.total > ceiling * s.good) continue
      const affordable = ((BigInt(budget) * d - n) * s.good) / (d * s.total)
      const qty = min(left, min(s.capacity, affordable))
      if (!qty) continue
      const maxPrice = (ceiling * s.good - s.extra) / s.units
      lines.push(s.name + ': ' + qty + ' годных шт., за годную ≈ ' + rub(round(s.total, s.good)) +
        ', цена по накладной до ' + rub(maxPrice) + ' за шт. по порогу прибыли.')
      left -= qty
      n = n * s.good + qty * s.total * d
      d *= s.good
    }
    if (!lines.length) return { ...scope, status: 'hold', amount: null,
      detail: period + ' · ' + (need ? 'Нет доступного объёма при заданных ограничениях.' : 'Потребности нет.') + source,
      action: need ? 'Проверьте бюджет, лимиты годных, затраты и порог прибыли.' : 'Не планируйте закупку.' }

    const reserve = (n + d - 1n) / d
    return { ...scope, status: 'model', amount: reserve,
      detail: period + ' · ' + lines.join(' ') + ' Покрыто ' + (BigInt(need) - left) + ' из ' + need +
        ', не хватает: ' + left + ' шт. Резерв полной стоимости: ' + rub(reserve) +
        ' из ' + rub(BigInt(budget)) + '. Это сценарий, не заказ.' + source,
      action: 'Подтвердите цены и выход годных. При изменении условий пересчитайте бюджет и прибыль.' }
  })
}
