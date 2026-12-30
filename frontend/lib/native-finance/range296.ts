import { formatDriverMoney as rub, roundDriverDivision } from './money'
import { normalize } from './normalize237'
import type { Row236 } from './types236'
import type { Context, Insight } from './types250'

// Equal contributions share a place; SKU only stabilizes display order.
function ranking(rows: Row236[], field: 'before' | 'after') {
  const sorted = [...rows].sort((a, b) => {
    if (a[field] !== b[field]) return a[field] > b[field] ? -1 : 1
    return a.item.sku.localeCompare(b.item.sku)
  })
  const places = new Map<string, number>()
  let place = 0
  sorted.forEach((row, i) => {
    if (!i || row[field] !== sorted[i - 1][field]) place = i + 1
    places.set(row.item.sku, place)
  })
  return { sorted, places }
}

function share(value: bigint, positive: bigint): string {
  const bps = roundDriverDivision(value * 10000n, positive)
  return String(bps / 100n) + ',' + String(bps % 100n).padStart(2, '0') + '%'
}

export function range296(ctx: Context): Insight[] {
  const insights: Insight[] = []
  const byStore = new Map<string, Context['entries']>()
  for (const entry of ctx.entries) {
    const key = JSON.stringify([entry.shop.market, entry.shop.id])
    const list = byStore.get(key) ?? []
    list.push(entry)
    byStore.set(key, list)
  }
  for (const entries of byStore.values()) {
    const { shop } = entries[0]
    const add = (insight: Insight) => insights.push({ ...insight, group: 'Разбор', store: shop.id })
    const rows = entries.map(e => e.row)
    const names = new Set(rows.map(r => r.item.sku.trim()))
    const basis = new Set(shop.profitBasis)
    if (names.size !== rows.length || names.has('') || shop.partial?.rows.length ||
        entries.some(e => e.shop.revision !== shop.revision ||
          e.shop.periods[0] !== shop.periods[0] || e.shop.periods[1] !== shop.periods[1]) ||
        (basis.size && (shop.profitBasis?.length !== rows.length || rows.some(r => !basis.has(r.item)))) ||
        rows.some(r => !r.ready || r.item.direct || typeof r.after !== 'bigint')) {
      add({ status: 'hold', title: 'Рейтинг ассортимента неполный', amount: null,
        detail: 'Без единого состава SKU доли вклада и места могут быть искажены.',
        action: 'Сверьте дубли, себестоимость и полноту начислений всех SKU за одну пару периодов.' })
      continue
    }
    const current = ranking(rows, 'after')
    let previous: Map<string, number> | undefined
    try {
      normalize(shop.periods, [])
      if (rows.every(r => typeof r.before === 'bigint')) previous = ranking(rows, 'before').places
    } catch {
      // The current cross-section does not depend on the length of the prior window.
    }
    if (!previous) add({ status: 'hold', title: 'Изменение мест не рассчитано', amount: null,
      detail: 'Текущий рейтинг не подтверждает изменение позиции.',
      action: 'Сверьте вклад тех же SKU за два непересекающихся равных периода или два полных месяца.' })

    const positive = rows.reduce((n, r) => r.after > 0n ? n + r.after : n, 0n)
    const losses = rows.filter(r => r.after < 0n)
    const drag = losses.reduce((n, r) => n + r.after, 0n)
    const net = positive + drag
    const period = shop.periods[1]
    for (const row of current.sorted) {
      const sku = row.item.sku
      const rank = current.places.get(sku)!
      const old = previous?.get(sku)
      const movement = old === undefined ? '' : old === rank ? ' Место не изменилось.'
        : ' Место: ' + old + ' → ' + rank + ' (' + (old > rank ? 'рост' : 'снижение') + ').'
      add({ sku, status: 'fact', title: 'Вклад в ассортимент · место ' + rank + ' из ' + rows.length,
        detail: period + ': ' + rub(row.after) + '.' + movement +
          (row.after < 0n ? ' Отрицательный вклад снижает итог магазина.'
            : row.after > 0n ? ' Доля положительного вклада: ' + share(row.after, positive) + '.' : ''),
        action: row.after < 0n ? 'Разберите цену закупки, возвраты и логистику по SKU.'
          : 'Сверьте объём продаж и вклад на единицу: место отражает общий вклад, не маржинальность.',
        amount: row.after })
      if (row.after < 0n) {
        add({ sku, status: 'model', title: 'Если прекратить продажи SKU',
          detail: 'Вклад магазина: ' + rub(net) + ' → ' + rub(net - row.after) +
            ', если исчезнут продажи и все затраты SKU, а остальные продажи не изменятся.',
          action: 'До вывода проверьте совместные покупки, остатки, списания и неизбежные расходы. Это не гарантированная экономия.',
          amount: -row.after })
      }
    }
    if (positive > 0n) {
      const best = current.sorted[0].after
      const leaders = rows.filter(r => r.after === best)
      const combined = best * BigInt(leaders.length)
      add({ status: 'fact', title: 'Концентрация положительного вклада',
        sku: leaders.length === 1 ? leaders[0].item.sku : undefined,
        detail: 'На первом месте SKU: ' + leaders.length + '. Их вклад ' + rub(combined) + ' из ' +
          rub(positive) + ' (' + share(combined, positive) + '). Убытки не уменьшают базу доли.',
        action: 'Проверьте наличие лидеров и зависимость от их поставщиков.', amount: combined })
    } else {
      add({ status: 'hold', title: 'Нет положительного вклада для расчёта долей',
        detail: 'Общий вклад ' + rub(net) + '. Концентрация не определена.',
        action: 'Проверьте цены и переменные затраты по товарам с нулевым и отрицательным вкладом.', amount: null })
    }
    if (losses.length) add({ status: 'fact', title: 'Влияние убыточных SKU',
      detail: 'Убыточных SKU: ' + losses.length + '. Их вклад ' + rub(drag) +
        ', положительный вклад ' + rub(positive) + ', итог ' + rub(net) + ' до общих расходов.',
      action: 'Начните с наибольшего убытка. Не прибавляйте сценарии вывода к фактическому итогу.', amount: drag })
  }
  return insights
}
