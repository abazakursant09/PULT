import { formatDriverMoney as money } from './money'
import type { Context, Insight } from './types250'

function deadline(row: Insight & { due?: string }) {
  const date = row.due
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date)
    return 'Срок: ' + date + '.'
  return row.status==='model' ? 'Проверьте до изменения цены или бюджета.' :
    row.status==='check' ? 'Проверьте до следующей закупки. Срок площадки не указан.' :
    'Срок не указан. Сверьте до следующего решения по товару.'
}

function criterion(row: Insight) {
  if (row.status === 'hold')
    return 'После загрузки недостающих данных повторите расчёт: у каждой строки должен быть источник.'
  if (row.status === 'model')
    return 'В следующей сопоставимой выгрузке сравните изменение вклада SKU с расчётом. Запишите отклонение, а не обещанную выгоду.'
  if (row.amount === null)
    return 'Найдите исходные строки отчёта и подтвердите сумму до принятия решения.'
  if (row.status === 'check')
    return 'Сверьте операции с отчётом: подтвердите сумму или укажите расхождение в рублях.'
  return 'Повторите расчёт по тем же строкам и периодам: сумма и знак должны совпасть до копейки.'
}

export function action64(ctx: Context, rows: Insight[]): Insight[] {
  const counts = new Map<string, number>()
  for (const shop of ctx.shops) counts.set(shop.id, (counts.get(shop.id) ?? 0) + 1)
  return rows.map(row => {
    const scoped = row.store?.trim() && counts.get(row.store) === 1
    const check = scoped ? criterion(row) : 'Сначала укажите один магазин и сверьте его с источником.'
    const label = row.status === 'model' ? 'Оценка' : row.status === 'fact' ? 'По расчёту' : 'К проверке'
    const amount = row.amount === null ? null : money(row.amount)
    const detail = amount === null || row.status === 'hold' || [row.title, row.detail, row.action].some(s => s.includes(amount))
      ? row.detail : [row.detail, label + ': ' + amount + '.'].filter(Boolean).join(' ')
    const suffix = deadline(row) + ' Критерий: ' + check
    const action = row.action.endsWith(suffix) ? row.action : [row.action, suffix].filter(Boolean).join(' ')
    return { ...row, detail, action }
  })
}
