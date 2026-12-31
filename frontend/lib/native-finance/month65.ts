import { formatDriverMoney as rub } from './money'
import type { Context, Insight } from './types250'

export function month65(ctx: Context, rows: Insight[]): Insight[] {
  const stores = new Map<string, Set<Context['shops'][number]>>()
  for (const shop of ctx.shops) {
    if (!shop.id.trim()) continue
    const owners = stores.get(shop.id) ?? new Set()
    owners.add(shop)
    stores.set(shop.id, owners)
  }

  // Input order is the priority. A hold is a fallback, never a monetary estimate.
  const selected = new Map<string, Insight>()
  for (const row of rows) {
    const id = row.store
    if (!id || !stores.has(id) || !row.title.trim() || !row.detail.trim() || !row.action.trim()) continue
    const prior = selected.get(id)
    if (!prior || (prior.status === 'hold' && row.status !== 'hold')) selected.set(id, row)
  }

  const plan: Insight[] = []
  for (const [store, owners] of stores) {
    const row = owners.size === 1 ? selected.get(store) : undefined
    const blocked = !row || row.status === 'hold'
    const amount = blocked ? null : row.amount
    const scope = row?.sku ? 'SKU ' + row.sku + ' · ' : ''
    const basis = row ? scope + row.title + '. ' + row.detail : owners.size > 1
      ? 'Один идентификатор относится к нескольким магазинам.'
      : 'Нет проверки, привязанной к этому магазину.'
    const start = row?.action ?? (owners.size > 1
      ? 'Сверьте идентификаторы магазинов и разделите отчёты.'
      : 'Сверьте продажи, возвраты и расходы по SKU за последний полный период.')
    const money = amount === null ? 'Сумма не определена.' :
      (row?.status === 'model' ? 'Сценарий, не гарантия: ' : 'Сумма для сверки: ') + rub(amount) + '.'
    const step = blocked ? 'Заполните пробелы и повторите расчёт.' :
      row.status === 'model' ? 'Проверьте одно изменение на ограниченном объёме с контролем.' :
        'Сопоставьте строки отчёта с документами и зафиксируйте расхождения.'
    plan.push({
      group: 'План', store, sku: row?.sku, status: row?.status ?? 'hold', amount,
      title: 'План на 30 дней · ' + (row?.title ?? 'Сверка данных магазина'),
      detail: basis + ' ' + money + ' Сроки внутренние, не требования площадки.',
      action: 'Дни 1–7: ' + start + ' Дни 8–21: ' + step +
        ' Дни 22–30: ' + (blocked ? 'Проверьте полноту данных и выберите одну задачу.' :
          row.status === 'model' ? 'Сравните вклад с контрольным периодом до расширения.' :
            'Сверьте итог с документами и отметьте нерешённые вопросы.'),
    })
  }
  return plan
}
