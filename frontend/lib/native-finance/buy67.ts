import type { Input67 } from './input67'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

type Candidate = { row: Input67; cost: bigint; net: bigint; qty: bigint }

// Общая проверка для подбора и повторного оборота, без второго распределения денег.
export function eligible67(row:Input67):boolean {
  return !!row.store.trim() && !!row.sku.trim() && !!row.period.trim() && !row.missing.length &&
    typeof row.cost==='bigint' && row.cost>0n && typeof row.net==='bigint' && row.net>0n &&
    row.qty!==null && Number.isSafeInteger(row.qty) && row.qty>0
}

export function buy67(rows: Input67[], budget: bigint | null): Insight[] {
  const unique = new Map<string, Input67>()
  const conflicts = new Set<string>()
  for (const row of rows) {
    if (!row.store.trim() || !row.sku.trim()) continue
    const id = JSON.stringify([row.store, row.sku])
    const prior = unique.get(id)
    if (!prior) unique.set(id, row)
    else if (prior.period !== row.period || prior.cost !== row.cost ||
      prior.qty !== row.qty || prior.net !== row.net) conflicts.add(id)
  }

  const excluded: Insight[] = []
  const candidates: Candidate[] = []
  for (const [id, row] of unique) {
    const { store, sku, period, qty, cost, net } = row
    const hold = (detail: string, action: string) => excluded.push({
      group: 'Закупки', store, sku, title: 'Закупка отложена', status: 'hold', amount: null, detail, action,
    })
    if (conflicts.has(id)) {
      hold('Несколько расчётов одного товара.', 'Выберите один период и сверьте цену закупки.')
    } else if (!period.trim() || net === null || cost === null || cost <= 0n ||
               qty === null || !Number.isSafeInteger(qty) || qty <= 0) {
      hold('Не подтверждены вклад, объём или цена закупки.', 'Сверьте продажи, расходы и себестоимость единицы.')
    } else if (net <= 0n) {
      hold(`${period}: вклад ${rub(net)}.`, 'Проверьте цену и расходы до повторной закупки.')
    } else if (!eligible67(row)) {
      hold('Не все расходы подтверждены.', 'Сверьте: '+row.missing.join(', ')+'.')
    } else if (budget === null || budget <= 0n) {
      hold('Нет положительного общего бюджета.', 'Укажите свободные деньги после резерва и обязательных платежей.')
    } else {
      candidates.push({ row, qty: BigInt(qty), net, cost })
    }
  }

  // Greedy by observed contribution per purchase ruble, without rounding the ratios.
  candidates.sort((a, b) => {
    const diff = a.net * b.qty * b.cost - b.net * a.qty * a.cost
    return diff > 0n ? -1 : diff < 0n ? 1 : 0
  })
  let remaining = budget ?? 0n
  const plan: Insight[] = []
  for (const { row, qty, cost, net } of candidates) {
    const { store, sku, period } = row
    const affordable = remaining / cost
    const units = affordable < qty ? affordable : qty
    const gain = net * units / qty
    if (!units || !gain) {
      excluded.push({ group: 'Закупки', store, sku, status: 'hold', amount: null, title: 'Вне бюджета закупки',
        detail: !units ? `Осталось ${rub(remaining)}, единица стоит ${rub(cost)}.` : 'Расчётный вклад меньше копейки.',
        action: 'Не расходуйте резерв. Пересмотрите объём и цену партии.' })
      continue
    }
    const spend = units * cost
    remaining -= spend
    plan.push({ group: 'Закупки', store, sku, status: 'model', amount: spend,
      title: `Сценарий закупки: ${units} шт.`,
      detail: `${period}: продано ${qty} шт. Закупка ${rub(spend)}, остаток общего бюджета ${rub(remaining)}. При прежнем вкладе на единицу — ${rub(gain)}.`,
      action: 'Спрос не гарантирован. Сверьте остатки и товары в пути. Оставьте резерв и платежи вне бюджета.' })
  }
  return [...plan, ...excluded]
}
