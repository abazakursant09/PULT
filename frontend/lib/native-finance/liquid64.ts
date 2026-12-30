import { capital63 } from './capital63'
import { formatDriverMoney as rub } from './money'
import type { Context, Insight } from './types250'

// capital63 maximizes gain, then minimizes spend. The first feasible budget
// attaining the same optimum is therefore the exact spend, not the gain.
function funding(ctx: Context, safe: number, optimum: bigint): bigint | null {
  const snapshot = ctx.snapshot!
  let lo = 0, hi = safe
  const feasible = (limit: number) => {
    const [summary] = capital63({ ...ctx, snapshot: { ...snapshot, safe: limit } })
    return summary?.status === 'model' && summary.amount === optimum
  }
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2)
    if (feasible(mid)) hi = mid
    else lo = mid
  }
  // A zero-fee movement may need no cash. capital63 rejects a zero
  // budget, so it cannot distinguish zero spend from one kopeck.
  if (hi === 1 && ctx.entries.some(e => e.row.item.assortment?.calendar?.offers?.move?.fee === 0)) {
    return null
  }
  return BigInt(hi)
}

export function liquid64(ctx: Context): Insight[] {
  const cash = ctx.snapshot
  const scope = { group: 'Бюджет', ...(ctx.shops.length === 1 ? { store: ctx.shops[0].id } : {}) }
  const hold = (detail: string, action: string): Insight[] => [{
    ...scope, title: 'Финансирование приостановлено', status: 'hold', amount: null, detail, action,
  }]
  if (!cash?.stamp?.trim() || !cash.period || !ctx.shops.length ||
      ctx.shops.some(shop => shop.periods[1] !== cash.period) ||
      cash.gap == null || !Number.isSafeInteger(cash.gap) || cash.gap < 0) {
    return hold('Нет сверенного календаря на период расчёта.',
      'Обновите календарь на 90 дней и сверьте период всех магазинов.')
  }
  if (cash.gap > 0) {
    return hold('Дефицит на горизонте 90 дней: ' + rub(BigInt(cash.gap)) + '. Новые расходы заблокированы.',
      'Перенесите платежи или пополните резерв. Затем пересчитайте календарь.')
  }
  if (cash.safe == null || !Number.isSafeInteger(cash.safe) || cash.safe < 0) {
    return hold('Свободный запас не подтверждён.', 'Сверьте остаток денег, резерв и обязательные платежи.')
  }
  const before = BigInt(cash.safe)
  const opening = 'Запас сверх резерва до финансирования: ' + rub(before) + '. '
  if (!cash.safe) return hold(opening + 'Нет свободных денег без будущих поступлений.',
    'Отложите закупки и рекламу до поступления денег.')

  const [plan] = capital63(ctx)
  if (plan?.status !== 'model' || plan.amount === null || plan.amount <= 0n) {
    return hold(opening + 'Расходы нового плана не подтверждены.',
      plan?.action ?? 'Сверьте условия закупок и затраты на рекламный тест.')
  }
  const spend = funding(ctx, cash.safe, plan.amount)
  if (spend === null || spend > before) return hold(opening + 'Не подтверждена точная сумма платежей.',
    'Уточните плату за перемещение и расходы по выбранным позициям.')
  const after = before - spend
  return [{
    ...scope, title: 'Запас после финансирования', status: 'model', amount: after,
    detail: opening + 'Платежи по общему плану: ' + rub(spend) + '. Останется ' + rub(after) +
      ' без будущих поступлений. Резерв уже учтён.',
    action: (after === 0n ? 'Свободный запас исчерпан. ' : '') +
      'Сверьте даты платежей и исключите уже внесённые расходы. Вывод денег пересчитайте после оплаты.',
  }]
}
