import { candidate85 } from './candidate85'
import type { Econ82 } from './economy82'
import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Insight } from './types250'
import type { Lot85 } from './types85'

export function ratio85(effect: bigint, capital: bigint): string {
  if (capital <= 0n) return 'не рассчитано'
  const bp = round(effect * 10000n, capital)
  const abs = bp < 0n ? -bp : bp
  return (bp < 0n ? '−' : '') + abs / 100n + ',' + String(abs % 100n).padStart(2, '0') + '%'
}

export function roi85(rows: Econ82[], store: string): Insight[] {
  const [current, previous] = [...new Set(rows.map(r => r.period))].sort().reverse()
  const groups = new Map<string, Econ82[]>()
  for (const row of rows) {
    if (row.period !== current && row.period !== previous) continue
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku, group)
  }
  const result: Insight[] = []
  for (const [sku, items] of groups) {
    const now = items.filter(r => r.period === current)
    if (!now.length) continue
    const old = items.filter(r => r.period === previous)
    const scope = { store, sku, group: 'Разбор', title: 'Доходность вложений в закупку', amount: null }
    const refs = [...new Set(items.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const dates = (old.length ? previous + ' → ' : '') + current + ' · '
    const lot: Lot85 | string = now.length !== 1 || old.length > 1
      ? 'Сверьте повторные строки SKU за период.' : candidate85(now[0], old[0])
    if (typeof lot === 'string' || !Number.isSafeInteger(lot.max) || lot.max <= 0 || lot.cost <= 0n) {
      result.push({ ...scope, status: 'hold', detail: dates + 'Доходность не рассчитана.' + source,
        action: typeof lot === 'string' ? lot : 'Проверьте размер партии и закупочную цену.' })
      continue
    }
    const capital = BigInt(lot.max) * lot.cost
    const effect = BigInt(lot.max) * lot.gain
    const perRuble = round(effect * 100n, capital)
    const rate = perRuble === 0n && effect > 0n ? 'менее 1 коп.' : rub(perRuble)
    result.push({ ...scope, status: 'model',
      detail: dates + 'Меньший объём продаж: ' + lot.demand + ' шт. При спаде на 10% и остатке ' +
        lot.stock + ' шт. максимальная закупка — ' + lot.max + ' шт. Вложения: ' + rub(capital) +
        '. При продаже всей партии вклад ' + rub(effect) + ', на 1 ₽ вложений — ' + rate +
        '. ROI по вкладу: ' + ratio85(effect, capital) + '. Это не чистая прибыль и не годовая ставка.' + source,
      action: 'До заказа проверьте спрос, закупочную цену и доступный бюджет.' })
  }
  return result
}
