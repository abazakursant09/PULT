import type { Group85 } from './plan85'
import type { Insight } from './types250'

const fields = [
  ['qty', 'Штуки'], ['sales', 'Выручка'], ['logistics', 'Логистика'],
  ['commission', 'Комиссия'], ['ads', 'Реклама'], ['stock', 'Остаток'], ['refunds', 'Возвраты'],
] as const

export function owner164(g: Group85, _sections: Insight[][], _disk?: Pick<Storage, 'getItem'>): Insight[] {
  // economy82 builds current from owner159. Scenario cards and saved inputs are not XLSX evidence.
  const { shop, current, duplicate } = g
  const store = shop.id, period = shop.periods[1]
  const scope = { store, group: 'Разбор', title: 'Что подтверждено в XLSX', amount: null }
  const ids = new Set(current.map(r => r.sku))
  const raw = shop.native81?.filter(r => r.period === period)
  if (!store.trim() || !period || !current.length || duplicate || ids.size !== current.length ||
      current.some(r => !r.sku.trim() || r.period !== period) ||
      (raw && (raw.length !== ids.size || new Set(raw.map(r => r.sku)).size !== ids.size ||
        raw.some(r => !ids.has(r.sku))))) {
    return [{ ...scope, status: 'hold', detail: (period || 'Период не указан') + ' · Охват SKU не подтверждён.',
      action: 'Сверьте ID магазина и период. Нужна одна строка на SKU без пропусков и дублей.' }]
  }

  const linked = current.filter(r => r.refs.some(s => s.trim()))
  const refs = [...new Set(linked.flatMap(r => r.refs.map(s => s.trim()).filter(Boolean)))]
  const source = refs.length ? ' Источник: ' + refs.slice(0, 3).join('; ') +
    (refs.length > 3 ? ' (ещё ' + (refs.length - 3) + ')' : '') : ''
  const gaps = new Map<string, string[]>()
  const counts: string[] = []
  for (const [key, label] of fields) {
    let known = 0, zeros = 0
    const absent: string[] = []
    for (const r of current) {
      const value = r[key]
      if (!r.refs.some(s => s.trim()) || value == null || !Number.isSafeInteger(value) || value < 0) {
        absent.push(r.sku)
        continue
      }
      known++
      if (value === 0) zeros++
    }
    counts.push(label + ' ' + known + '/' + current.length + (zeros ? ' (нулей: ' + zeros + ')' : ''))
    if (absent.length) gaps.set(key, absent)
  }
  const needs = fields.filter(([key]) => gaps.has(key)).map(([key, label]) => {
    const skus = gaps.get(key)!
    return label + ': ' + skus.slice(0, 2).join(', ') + (skus.length > 2 ? ' и ещё ' + (skus.length - 2) : '')
  })
  const checks = ['ID магазина, SKU, период и упаковка']
  if (gaps.has('qty') || gaps.has('sales')) checks.push('проданные штуки и валовая сумма')
  if (gaps.has('logistics') || gaps.has('commission')) checks.push('заказ или отправление, вид и сумма удержания')
  if (gaps.has('ads')) checks.push('кампания, SKU и расход')
  if (gaps.has('stock')) checks.push('склад и остаток на ' + period.slice(-10))
  if (gaps.has('refunds')) checks.push('возврат, исходная продажа и сумма')
  return [{ ...scope, status: !linked.length ? 'hold' : gaps.size ? 'check' : 'fact',
    detail: period + ' · Подтверждено по SKU: ' + counts.join('; ') + '.' +
      (linked.length < current.length ? ' Без ссылок: ' + (current.length - linked.length) + ' SKU.' : '') + source,
    action: gaps.size ? 'Не подтверждено: ' + needs.join('; ') + '. Сверьте: ' + checks.join('; ') + '.' :
      'Все семь полей заполнены. Перед сравнением сверьте штрихкод и упаковку.' }]
}
