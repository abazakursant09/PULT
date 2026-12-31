import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight } from './types250'

const fields = ['qty', 'sales', 'refunds', 'fee', 'delivery', 'ads', 'other'] as const
const validCost = (value: unknown): value is bigint => typeof value === 'bigint' && value >= 0n

function comparable(periods: string[]): boolean {
  try {
    const { beforeDays, afterDays } = normalize(periods, [])
    return beforeDays === afterDays &&
      Date.parse(periods[1].slice(0, 10)) - Date.parse(periods[0].slice(-10)) === 86400000
  } catch {
    return false
  }
}

function saved({ shop, row, points }: Entry, index: 0 | 1) {
  const period = shop.periods[index]
  const matches = points.filter(p => p.period === period)
  const current = index === 1 ? row.cost : null
  if (!matches.length) return { cost: current, restored: false }
  const point = matches[0]
  const data = row.item.pair[index]
  if (matches.length !== 1 || fields.some(k => point[k] !== data[k]) ||
      point.contribution !== (index === 0 ? row.before : row.after) ||
      (current !== null && point.cost !== null && current !== point.cost)) return null
  return { cost: current ?? point.cost, restored: current === null && validCost(point.cost) }
}

export function cost264(ctx: Context): Insight[] {
  const result: Insight[] = []
  const key = ({ shop, row }: Entry) => JSON.stringify([shop.market, shop.id, row.item.sku])
  const counts = new Map<string, number>()
  for (const entry of ctx.entries) counts.set(key(entry), (counts.get(key(entry)) ?? 0) + 1)
  for (const entry of ctx.entries) {
    const { shop, row } = entry
    const { item } = row
    const { sku, unit } = item
    const add = (status: Insight['status'], title: string, detail: string, action: string, amount: bigint | null = null) =>
      result.push({ group: 'Разбор', store: shop.id, sku, status, title, detail, action, amount })
    const id = key(entry)
    if (!counts.has(id)) continue
    const duplicate = counts.get(id) !== 1
    counts.delete(id)
    if (duplicate || !sku.trim() || !unit.trim() || item.direct || !row.ready ||
        shop.partial?.rows.some(p => p.sku === sku) || item.pair?.length !== 2 ||
        typeof row.before !== 'bigint' || typeof row.after !== 'bigint') {
      add('hold', 'Нужна сверка себестоимости', 'Нет однозначной пары расчётов по товару.',
        'Проверьте дубли SKU, единицу измерения и полноту начислений за оба периода.')
      continue
    }
    if (!comparable(shop.periods)) {
      add('hold', 'Периоды несопоставимы', shop.periods.join(' → '),
        'Выберите два соседних периода одинаковой длины без пересечений.')
      continue
    }
    if (item.pair.some(p => !p || !fields.every(k => Number.isSafeInteger(p[k])) ||
        p.qty <= 0 || p.sales <= 0 || p.refunds !== 0 || p.previous !== 0 || p.current !== 0)) {
      add('hold', 'Нет чистой базы на единицу', 'Нулевые продажи, возвраты или неполные суммы искажают сравнение.',
        'Сверьте выкупы и возвраты по исходным заказам. Нужны положительные продажи в обоих периодах.')
      continue
    }
    const prior = saved(entry, 0), current = saved(entry, 1)
    if (!prior || !current) {
      add('hold', 'История расходится с отчётом', shop.periods.join(' → '),
        'Сверьте повторные записи, вклад и себестоимость за те же даты.')
      continue
    }
    if (!validCost(current.cost)) {
      add('hold', 'Неизвестна текущая себестоимость', 'Нет цены за ' + shop.periods[1] + '.',
        'Введите закупочную стоимость одной единицы за этот период.')
      continue
    }
    const [a, b] = item.pair
    const q0 = BigInt(a.qty), q1 = BigInt(b.qty)
    const cost = current.cost
    const available = row.after + cost * q1
    const scope = shop.periods.join(' → ')
    if (current.restored) {
      add('fact', 'Восстановлена себестоимость', shop.periods[1] + ': ' + rub(cost) + ' за ' + unit + '.',
        'Сверьте с закупочным документом за те же даты.', cost)
    }
    if (available < 0n) {
      add('hold', 'Закупочная цена не покроет разрыв',
        'Даже при бесплатном товаре вклад составит ' + rub(available) + '.',
        'Сначала проверьте цену реализации, комиссию и логистику.')
    } else {
      const cap = available / q1
      const preserve = available * q0 - (row.before > 0n ? row.before : 0n) * q1
      add('model', 'Предел закупочной цены до нулевого вклада',
        shop.periods[1] + ': до ' + rub(cap) + ' за ' + unit + ' при тех же продажах и прочих расходах.',
        preserve < 0n ? 'Прежний вклад на единицу не восстановить одной скидкой поставщика.'
          : 'Для сохранения неотрицательного вклада не ниже прежнего на единицу — до ' +
            rub(preserve / (q0 * q1)) + '.', cap)
    }
    if (!validCost(prior.cost)) {
      add('hold', 'Нет прошлой цены закупки', 'За ' + shop.periods[0] + ' себестоимость не сохранена.',
        'Укажите цену за этот период. Текущая цена не заменяет прошлую.')
      continue
    }
    const previous = prior.cost
    const oldSpend = previous * q0, spend = cost * q1
    const priceEffect = (previous - cost) * q1
    const volumeEffect = previous * (q1 - q0)
    add('fact', 'Динамика затрат на товар',
      scope + ': ' + rub(previous) + ' → ' + rub(cost) + ' за ' + unit + '; ' +
      a.qty + ' → ' + b.qty + ' ед. Затраты ' + rub(oldSpend) + ' → ' + rub(spend) + '.',
      'Сверьте стоимость проданных единиц с закупочными документами. Это не движение денег.', spend - oldSpend)
    add('fact', 'Влияние закупочной цены на вклад',
      'При текущем объёме ' + b.qty + ' ед. изменение цены дало ' + rub(priceEffect, true) +
      ' к вкладу. Отдельно объём изменил затраты на ' + rub(volumeEffect, true) + ' по прежней цене.',
      priceEffect < 0n ? 'Проверьте условия возврата к цене ' + rub(previous) + ' за ' + unit + '.'
        : 'Проверьте, сохраняется ли цена при следующем объёме закупки.', priceEffect)
  }
  return result
}
