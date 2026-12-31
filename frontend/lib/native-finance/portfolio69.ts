import { purchaseCap399 } from './links399'
import { opt68 } from './opt68'
import { formatDriverMoney as rub } from './money'
import type { Item68 } from './input68'
import type { Insight } from './types250'

const names = new Map([['wildberries', 'WB'], ['ozon', 'Ozon'], ['yandex', 'Яндекс Маркет']])
const key = (r: { store: string; sku: string }) => JSON.stringify([r.store, r.sku])
const group = 'Бюджет'

export function portfolio69(rows: Item68[], limit: bigint | null, deadline: number | null): Insight[] {
  const hold = (detail: string, action: string): Insight[] => [{
    group, status: 'hold', amount: null, title: 'Распределение по площадкам отложено', detail, action,
  }]
  if (limit === null || limit <= 0n || deadline === null || !Number.isSafeInteger(deadline) || deadline <= 0) {
    return hold('Нужны свободные деньги и срок их использования.',
      'Вычтите резерв и обязательные платежи. Укажите доступное число дней.')
  }

  const unique = new Map<string, Item68>()
  const markets = new Map<string, string>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    const id = key(row), prior = unique.get(id)
    if (markets.has(row.store) && markets.get(row.store) !== row.market) {
      return hold('Магазин связан с разными площадками.', 'Сверьте идентификаторы магазинов.')
    }
    markets.set(row.store, row.market)
    if (!prior) unique.set(id, row)
    else if (prior.period !== row.period || prior.net !== row.net || prior.qty !== row.qty ||
      prior.cost !== row.cost || prior.days !== row.days || prior.stock !== row.stock ||
      prior.incoming !== row.incoming || prior.previous !== row.previous || row.missing.length) conflicts.add(id)
  }

  const candidates = [...unique.values()].flatMap(r => {
    const cap = purchaseCap399(r)
    if (conflicts.has(key(r)) || !names.has(r.market) || !r.store.trim() || !r.sku.trim() ||
        !r.period.trim() || r.missing.length || r.net === null || r.net <= 0n || r.cost === null ||
        r.cost <= 0n || !cap || r.days === null || !Number.isSafeInteger(r.days) ||
        r.days <= 0 || r.days > deadline) return []
    return [{ ...r, cap }]
  })
  const picks = opt68(candidates, limit)
  if (!picks) return hold('Превышен лимит точного подбора.', 'Сократите число вариантов и повторите расчёт.')
  if (!picks.length) return hold('В заданный срок и бюджет нет подтверждённых выгодных партий.',
    'Сверьте вклад, себестоимость, остатки, товар в пути и срок до выплаты.')

  const totals = new Map<string, { spend: bigint; gain: bigint; days: number; units: bigint; risk: boolean }>()
  let spent = 0n
  for (const pick of picks) {
    const row = unique.get(key(pick))!
    const total = totals.get(row.market) ?? { spend: 0n, gain: 0n, days: 0, units: 0n, risk: false }
    total.spend += pick.spend
    total.gain += pick.gain
    total.units += BigInt(pick.units)
    total.days = Math.max(total.days, row.days!)
    total.risk ||= row.previous === null || row.previous <= 0n
    totals.set(row.market, total)
    spent += pick.spend
  }

  const plan: Insight[] = [{
    group, status: 'model', amount: null, title: 'Единый лимит на закупки',
    detail: `Из ${rub(limit)} распределено ${rub(spent)}, осталось ${rub(limit - spent)}. Исключено до подбора: ${unique.size - candidates.length} поз. ` +
      (totals.size === 1 ? 'Вся закупка зависит от одной площадки.' : 'Спрос принят на уровне прошлого периода.'),
    action: 'Не складывайте с другими планами. Перенос денег или товара между площадками не учтён.',
  }]
  for (const [market, total] of totals) {
    plan.push({ group, status: 'model', title: 'Закупка · ' + names.get(market), amount: total.spend,
      detail: `${total.units} шт. за ${rub(total.spend)}. Возможный вклад ${rub(total.gain)}. Ожидание выплаты: максимум ${total.days} дн. из ${deadline}.`,
      action: (total.days === deadline ? 'Нет запаса на задержку выплаты. ' : '') +
        (total.risk ? 'Проверьте спрос: не у всех товаров подтверждён прошлый положительный вклад.' :
          'Перед заказом подтвердите спрос и дату выплаты.') })
  }
  return plan
}
