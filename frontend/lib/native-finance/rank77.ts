import { formatDriverMoney as rub, roundDriverDivision as round } from './money'
import type { Supply77 } from './suppliers77'
import type { Insight } from './types250'

type Lot = { row: Supply77; total: bigint; good: bigint; source: string }

function percent(count: number, units: number): string {
  const bp = round(BigInt(count) * 10000n, BigInt(units))
  return `${bp / 100n},${String(bp % 100n).padStart(2, '0')}%`
}

function compare(a: Lot, b: Lot): number {
  const diff = a.total * b.good - b.total * a.good
  return diff < 0n ? -1 : diff > 0n ? 1 : 0
}

export function rank77(rows: Supply77[], store: string): Insight[] {
  const latest = new Map<string, Supply77[]>()
  for (const row of rows) {
    const group = latest.get(row.sku)
    if (!group || row.period > group[0].period) latest.set(row.sku, [row])
    else if (row.period === group[0].period) group.push(row)
  }

  const result: Insight[] = []
  for (const [sku, items] of latest) {
    const scope = { store, sku, group: 'Разбор' }
    const counts = new Map<string, number>()
    for (const r of items) counts.set(r.supplier, (counts.get(r.supplier) ?? 0) + 1)
    const lots: Lot[] = []
    const held: Insight[] = []
    for (const row of items) {
      const { supplier, lot, period, price, units, short, defects, freight, credit, loss, delay, returns } = row
      const refs = [...new Set(row.refs.filter(r => r.trim()))]
      const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
      const hold = (why: string) => held.push({ ...scope, status: 'hold', amount: null,
        title: supplier + ' · партия вне рейтинга',
        detail: `${period} · партия ${lot}. ${why}` + source,
        action: 'Сверьте накладную, акт приёмки и возмещения по партии.' })
      if (counts.get(supplier) !== 1) {
        hold('Для одного поставщика и SKU указано несколько строк.')
        continue
      }
      if (![store, sku, period, supplier, lot].every(s => s.trim()) || !refs.length ||
          ![price, units, short, defects, freight, credit, loss, delay, returns]
            .every(v => Number.isSafeInteger(v) && v >= 0) || units < 1 || short > units - defects) {
        hold('Не подтверждены данные поставки или расходы.')
        continue
      }
      const good = BigInt(units - short - defects)
      const total = BigInt(price) * BigInt(units) + BigInt(freight) - BigInt(credit) + BigInt(loss)
      if (!good || total < 0n) {
        hold(!good ? 'Нет годных единиц.' : 'Возмещение превышает расходы.')
        continue
      }
      lots.push({ row, total, good, source })
    }

    lots.sort((a, b) => compare(a, b) || a.row.supplier.localeCompare(b.row.supplier, 'ru'))
    let rank = 0
    lots.forEach((lot, i) => {
      if (!i || compare(lots[i - 1], lot) !== 0) rank = i + 1
      const r = lot.row
      const amount = round(lot.total, lot.good)
      result.push({ ...scope, status: 'fact', amount,
        title: `№${rank} · ${r.supplier} · ${rub(amount)} за годную штуку`,
        detail: `${r.period} · партия ${r.lot}. Годных: ${lot.good} из ${r.units} шт. ` +
          `От количества по накладной: недостача ${r.short} (${percent(r.short, r.units)}), ` +
          `брак ${r.defects} (${percent(r.defects, r.units)}), возвраты покупателей ${r.returns} (${percent(r.returns, r.units)}). ` +
          `Просрочка: ${r.delay} дн. Затраты с доставкой и потерями за вычетом компенсации: ${rub(lot.total)}.` + lot.source,
        action: 'Сравните стоимость и просрочку перед заказом. Возвраты на поставку не доказывают вину поставщика.' })
    })
    result.push(...held)
  }
  return result
}
