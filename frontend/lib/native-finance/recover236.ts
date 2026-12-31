import { queue } from './director'
import { formatDriverMoney } from './money'
import type { PulseShop } from './types'
import type { Action236, Row236 } from './types236'

const tabs = { ads: 3, price: 4, delivery: 7 }
const fields = ['sales', 'refunds', 'fee', 'delivery', 'ads', 'other', 'qty', 'previous', 'current'] as const

export function recover(shop: PulseShop, rows: Row236[]): Action236[] {
  const partial = new Set(shop.partial?.rows.map(row => row.sku))
  const basis = shop.profitBasis && new Set(shop.profitBasis
    .filter(item => !item.direct).map(item => JSON.stringify([item.sku, item.unit])))
  const ready = rows.filter(({ item, ready, cost }) => {
    if (!ready || item.direct || cost == null || !item.sku.trim() || partial.has(item.sku)) return false
    if (basis && !basis.has(JSON.stringify([item.sku, item.unit]))) return false
    return item.pair?.length === 2 && item.pair.every(period =>
      period && fields.every(key => Number.isSafeInteger(period[key])))
  })
  const seen = new Set<string>()
  const actions: Action236[] = []
  for (const { row, report } of queue(ready.map(r => ({ ...r, factors: {} }))).entries) {
    const { sku } = row.item
    if (seen.has(sku)) continue
    seen.add(sku)
    const best = report.best
    const amount = best ? Number(best.gain) : null
    if (amount !== null && !Number.isSafeInteger(amount)) {
      throw new Error('Оценка эффекта превышает предел точного расчёта в копейках.')
    }
    let detail = 'Сверьте себестоимость, комиссии и возвраты за оба периода. Подтверждённой суммы экономии нет.'
    if (best) {
      const target = formatDriverMoney(best.target)
      detail = best.kind === 'price'
        ? `Проверьте цену ${target} за единицу. Расчёт предполагает текущий объём продаж и неизменную ставку комиссии.`
        : `Ориентир расходов на ${best.kind === 'ads' ? 'рекламу' : 'доставку'} — ${target} при текущем объёме. Эффект возможен, если затраты на единицу вернутся к уровню прошлого периода без снижения продаж.`
    }
    actions.push({
      id: JSON.stringify(['recover', shop.market, shop.id, sku]),
      title: `${shop.market} · ${sku}: ${best?.title ?? 'Сверить прибыль и расходы по товару'}`,
      detail, amount, tab: best ? tabs[best.kind] : 1, priority: 1,
    })
  }
  return actions
}
