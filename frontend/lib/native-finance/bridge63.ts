import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Context, Entry, Insight } from './types250'

const fields = ['sales', 'refunds', 'qty', 'fee', 'delivery', 'ads', 'other'] as const
const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n)

function bridge({ shop, row, points }: Entry, duplicate: boolean): Insight {
  const { item, before, after } = row
  const base = { group: 'Разбор', store: shop.id, sku: item.sku }
  const hold = (action: string): Insight => ({ ...base, status: 'hold', amount: null,
    title: 'Вклад не сверён', detail: 'Разложение по SKU не подтверждено.', action })
  if (duplicate || !shop.id.trim() || !item.sku.trim() || !item.unit.trim() || !row.ready ||
      item.direct || typeof item.net !== 'boolean' || item.pair?.length !== 2 ||
      shop.partial?.rows.some(r => r.sku === item.sku))
    return hold('Проверьте дубли и полноту двух отчётов по товару.')
  try {
    normalize(shop.periods, [])
  } catch {
    return hold('Выберите два сопоставимых периода без пересечения.')
  }

  const parts: bigint[][] = []
  let priorCost = 0n
  for (const i of [0, 1] as const) {
    const p = item.pair[i]
    const total = i ? after : before
    if (!p || !fields.every(k => Number.isSafeInteger(p[k])) || p.qty < 0 || p.sales < 0 ||
        !Number.isSafeInteger(p.current) || p.current < 0 || p.current > p.qty ||
        !Number.isSafeInteger(p.previous) || p.previous < 0 || p.refunds > 0 ||
        (p.current + p.previous > 0) !== (p.refunds < 0) || (item.net && p.fee !== 0))
      return hold('Сверьте продажи, возвраты и удержания. Комиссию из нетто повторно не вычитаем.')
    if (p.previous && (!i || p.previous > item.pair[0].qty - item.pair[0].current ||
        Date.parse(shop.periods[1].slice(0, 10)) - Date.parse(shop.periods[0].slice(-10)) !== 86400000))
      return hold('Сверьте возвраты с количеством продаж за предыдущий смежный период.')
    const saved = points.filter(s => s.period === shop.periods[i])
    const point = saved[0]
    const explicit = i ? row.cost : row.beforeCost
    if (saved.length > 1 || (point && (point.contribution !== total || fields.some(k => point[k] !== p[k]) ||
        (explicit != null && point.cost != null && explicit !== point.cost))))
      return hold('Сверьте сохранённые суммы и версию отчёта за ' + shop.periods[i] + '.')
    const qty = p.qty - p.current
    const cost = explicit ?? point?.cost ?? (qty === 0 ? 0n : null)
    if (typeof cost !== 'bigint' || cost < 0n)
      return hold('Укажите себестоимость за ' + shop.periods[i] + '.')
    // Refunds are signed cash amounts. Restore inventory only in the purchase component.
    const purchase = -BigInt(qty) * cost + BigInt(p.previous) * priorCost
    const values = [BigInt(p.sales), BigInt(p.refunds), purchase, -BigInt(p.fee),
      -BigInt(p.delivery), -BigInt(p.ads), -BigInt(p.other)]
    if (sum(values) !== total) return hold('Сумма статей не совпадает с вкладом за ' + shop.periods[i] + '. Сверьте отчёт.')
    parts.push(values)
    priorCost = cost
  }
  const amounts = parts[1].map((v, i) => v - parts[0][i])
  const amount = after - before
  const check = sum(amounts)
  if (check !== amount) return hold('Перепроверьте расхождение между статьями и изменением вклада.')
  const labels = ['Продажи', 'возвраты', 'закупка', 'комиссия', 'доставка', 'реклама', 'прочие']
  const detail = labels.map((label, i) => i === 3 && item.net ? 'комиссия уже в продажах' :
    label + ': ' + rub(amounts[i], true)).join('; ')
  return { ...base, status: 'fact', amount, title: 'Изменение вклада: ' + rub(amount, true),
    detail: `Вклад: ${rub(before)} → ${rub(after)}. ${detail}. Контроль: ${rub(check, true)}, расхождение 0,00 ₽.`,
    action: 'Сверьте отрицательные статьи. Возврат товара уменьшает затраты на закупку.' }
}

export function bridge63(ctx: Context): Insight[] {
  const unique = new Map<string, { entry: Entry; duplicate: boolean }>()
  for (const entry of ctx.entries) {
    const id = JSON.stringify([entry.shop.id, entry.row.item.sku])
    unique.set(id, { entry, duplicate: unique.has(id) })
  }
  return Array.from(unique.values(), ({ entry, duplicate }) => bridge(entry, duplicate))
}
