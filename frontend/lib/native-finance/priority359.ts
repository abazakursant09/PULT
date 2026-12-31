import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

type Section = { name: string; rows: Insight[] }
type Routed = Insight & { destination?: number; route208?: number }
type Choice = { row: Insight; index: number }

export function priority359(sections: Section[], store: string): Choice | null {
  if (!store.trim()) return null
  const local = (i: number): Routed[] => (sections[i]?.rows ?? []).filter(r => r.store === store)
  const pending = (r: Insight) => r.status === 'hold' || r.status === 'check'
  const actionable = (r: Insight) => !!r.action.trim() && !!r.title.trim()
  const step = (row: Routed, index: number): Choice => {
    const target = row.destination ?? row.route208
    if (target !== undefined && Number.isInteger(target) && target >= 0) {
      const matches = local(target).filter(r => r.sku === row.sku)
      if (matches.length === 1) return { row, index: target }
    }
    return { row, index }
  }

  const summaries = local(131), profits = local(143)
  const guide = local(145).find(actionable)
  const fallback = local(136).find(actionable)
  const summary = summaries[0], profit = profits[0]
  if (summaries.length > 1 || profits.length > 1) return null
  const clarify = (row: Routed): Routed => {
    const partial = row.title === 'Дополните выгрузку'
    const reasons = local(135).filter(r => pending(r) && (!row.sku || r.sku === row.sku))
    const period = row.detail.match(/\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d/)?.[0]
    const reason = partial && reasons.length === 1 ? reasons[0] : undefined
    const evidence = reason && (!period || !reason.detail.includes('/') || reason.detail.includes(period)) ? reason : row
    const text = evidence.title + ' ' + evidence.action
    const when = period ? ' за ' + period : ''
    if (/сводку и детализацию|сводка WB|детализаци[яю] WB|коду номенклатуры/i.test(text)) {
      if (/«Количество»/.test(text)) return { ...row, title: 'WB · без выкупов не рассчитать себестоимость продаж',
        action: 'В детализации'+when+' найдите код номенклатуры и сверьте «Количество» в строках продажи.' }
      return { ...row, title: 'WB · не подтверждено, сколько начислено за товар',
        action: 'Сверьте номер отчёта и сумму «К перечислению за товар» в сводке и детализации'+when+
          '. Если они различаются, загрузите файлы одного отчёта.' }
    }
    if (/Передано в доставку|выкупленные штуки по SKU/i.test(evidence.action))
      return { ...row, title: 'Яндекс Маркет · передача в доставку не подтверждает выкуп',
        action: 'В отчёте по заказам'+when+' сверьте по заказу и SKU, сколько штук покупатель забрал. По сумме платежа этого не определить.' }
    if (/платежи, заказы и услуги с номерами заказов и SKU/i.test(text))
      return { ...row, title: 'Яндекс Маркет · не все начисления связаны с товаром',
        action: 'Сопоставьте номер заказа и SKU в заказах, платежах и услугах'+when+'. Загрузите недостающие отчёты.' }
    if (/«Количество» по SKU в строках продаж, не услуг/i.test(evidence.action))
      return { ...row, title: 'Ozon · без числа продаж не рассчитать себестоимость', action: evidence.action }
    if (/«Сумма итого, руб\.»|начисления с SKU, датой, суммой и количеством продаж/i.test(text))
      return { ...row, title: 'Ozon · без начислений не рассчитать вклад товара',
        action: 'Откройте отчёт по начислениям'+when+' и сверьте SKU, дату и «Сумма итого, руб.» по операциям товара.' }
    if (partial) return { ...row, title: 'Для расчёта не хватает операций по товарам',
      action: 'Откройте «Что подтверждено в XLSX» и сверьте пропуски по SKU с отчётом'+when+'.' }
    return row
  }
  if (summary && (pending(summary) || summary.amount === null)) {
    if (guide && pending(guide)) return step(clarify(guide), 145)
    return { row: clarify(summary), index: 131 }
  }
  if (profit && (pending(profit) || profit.amount === null)) {
    // pilot239 emits this prompt only after reconciling the SKU contributions.
    const expenses = summary?.status === 'fact' && profit.action.startsWith('Укажите налог, постоянные и прочие расходы магазина')
    if (expenses) return { index: 143, row: { ...profit, status: 'check', amount: null,
      title: 'Вклад товаров известен, прибыль магазина — пока нет',
      action: 'В «Прибыли собственника» укажите налог, постоянные и прочие расходы без уже учтённых по SKU. Если расходов нет, введите 0.' } }
    if (guide?.status === 'hold') return step(clarify(guide), 145)
    return { row: clarify(profit), index: 143 }
  }
  if (guide?.status === 'hold') return step(clarify(guide), 145)

  const linked = (index: number, status: 'fact' | 'model') => {
    const rows = local(index)
    const counts = new Map<string, number>()
    for (const r of rows) if (r.sku) counts.set(r.sku, (counts.get(r.sku) ?? 0) + 1)
    return rows.find(r => r.sku?.trim() && counts.get(r.sku) === 1 && r.status === status &&
      typeof r.amount === 'bigint' && (status === 'fact' || r.amount > 0n) && actionable(r))
  }
  const result = linked(139, 'fact')
  if (result) {
    const action = result.action.replace(/^Сильнее повлиял (объём|вклад на штуку)\.\s*/, '').trim()
    const next = !action || action === result.title ? 'Сверьте продажи и расходы за оба периода.' : action
    return { index: 139, row: { ...result,
      title: 'Динамика после отметки · ' + rub(result.amount!, true),
      action: /не доказан|не доказывает/i.test(next) ? next : next + ' Связь с действием не доказана.' } }
  }
  const accuracy = local(140)
  if (accuracy.length === 1) {
    const r = accuracy[0]
    const error = r.detail.match(/средняя абсолютная ошибка ([\d\s]+,\d{2}\s*₽)/i)
    if (error && (r.status === 'fact' || r.status === 'check') && actionable(r))
      return { index: 140, row: { ...r, title: 'Средняя ошибка прогноза на SKU · '+error[1],
        action: /ещё один месяц|один месяц/i.test(r.action) ? r.action :
          r.action + ' Один месяц не показывает устойчивую точность.' } }
  }
  const model = linked(142, 'model')
  if (model) return { row: model, index: 142 }
  if (fallback) return step(fallback, 136)
  return guide ? step(guide, 145) : null
}
