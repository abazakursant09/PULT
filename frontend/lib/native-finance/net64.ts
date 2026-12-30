import { economics451 } from './economics451'
import { trust316 } from './trust316'
import { verdict } from './verdict237'
import { formatDriverMoney as rub } from './money'
import type { Row236 } from './types236'
import type { Context, Insight } from './types250'

export function net64(ctx: Context): Insight[] {
  const { shops, entries, snapshot: s } = ctx
  const scope = { group: 'Разбор', store: shops.length === 1 ? shops[0].id : undefined }
  const hold = (detail: string, action = 'Сверьте вклад всех SKU, постоянные расходы и налог за период.'): Insight[] =>
    [{ ...scope, title: 'Прибыль собственника не подтверждена', status: 'hold', amount: null, detail, action }]
  if (!shops.length || !entries.length)
    return hold('Известных сумм расходов недостаточно для расчёта прибыли.',
      'Проверьте комплект XLSX: нужны продажи, возвраты и расходы по товарам. Для чистой прибыли дополнительно нужны себестоимость, постоянные расходы и налог за один период.')
  if (!s || !s.stamp?.trim() || !s.period || s.period !== shops[0].periods[1])
    return hold('За текущий период не подтверждены постоянные расходы и налог.')
  if (!Array.isArray(s.missing)) return hold('Не подтверждена полнота расходов и налога.')
  if (s.missing.length || s.net === null || !Number.isSafeInteger(s.net))
    return hold(s.missing.join(' ') || 'Нет подтверждения постоянных расходов и налога.')

  const allowed = new Set(shops)
  const rows: Record<string, Row236[]> = Object.create(null)
  for (const { shop, row } of entries) {
    if (!allowed.has(shop)) return hold('Есть расчёт из другого отчёта магазина.')
    rows[shop.id] ??= []
    rows[shop.id].push(row)
  }
  const checked = trust316(ctx)
  const issue = checked.find(r => r.status !== 'fact')
  if (issue) return hold(issue.title + '. ' + issue.action)
  const result = verdict(shops, rows, s, false)
  if (result.amount === null || result.amount !== s.net) return hold(result.detail)
  const items = economics451(ctx)
  const bad = items.find(r => r.status !== 'fact' || r.amount === null)
  if (bad) return hold('SKU ' + bad.sku + ': ' + bad.title + '.', bad.action)
  if (items.length !== entries.length) return hold('Не все товары прошли сверку.')
  const contribution = items.reduce((sum, r) => sum + r.amount!, 0n)
  const amount = BigInt(s.net)
  const expenses = contribution - amount
  if (expenses < 0n) return hold('Итог выше вклада товаров. Повторно подтвердите расходы и налог.')
  return [{ ...scope, status: 'fact', amount, title: amount < 0n ? 'Убыток собственника' : 'Чистая прибыль собственника',
    detail: `${s.period}. Вклад товаров ${rub(contribution)}, постоянные расходы и налог вместе ${rub(expenses)}. Итог ${rub(amount)}.`,
    action: 'Перед выводом денег проверьте остаток и предстоящие платежи.' }]
}
