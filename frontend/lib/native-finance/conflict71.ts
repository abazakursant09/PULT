import type { PulseShop } from './types'
import type { Insight } from './types250'

type Section = { name: string; rows: Insight[] }
const key = (r: Insight) => JSON.stringify([r.store, r.sku])
const balances = new Set(['Рейтинг товаров', 'Скрытые убытки', 'Убыточные товары', 'Экономика SKU'])
const plans = new Set(['Общий бюджет', 'Бюджет закупки', 'Повторные закупки', 'Деньги по площадкам'])

export function conflict71(sections: Section[]): { sections: Section[]; issues: Insight[] } {
  const losses = new Set<string>()
  const gaps = new Set<PulseShop['id']>()
  let globalGap = false
  for (const { name, rows } of sections) for (const r of rows) {
    // Changes in contribution and hypothetical losses are not current balances.
    if (r.store && r.sku && r.amount !== null && r.amount < 0n &&
        (r.status === 'fact' || r.status === 'check') &&
        (balances.has(name) || (name === 'Расчёт по товару' && r.title === 'Вклад после себестоимости')))
      losses.add(key(r))
    if ((name === 'Деньги и резерв' && (r.title === 'Риск кассового разрыва' ||
        r.title === 'Платежи затронут резерв' || (r.title.startsWith('Лимит закупки') && r.amount === 0n))) ||
        (name === 'Запас денег' && r.status === 'hold' &&
          /Дефицит на горизонте|Нет свободных денег/.test(r.detail))) {
      if (r.store) gaps.add(r.store)
      else globalGap = true
    }
  }

  const cash = (r: Insight) => globalGap || (r.store ? gaps.has(r.store) : gaps.size > 0)
  const blocked = (r: Insight) => cash(r) || losses.has(key(r))
  const stale = new Set<string>()
  const active = new Set<string>()
  for (const { name, rows } of sections) if (plans.has(name)) {
    for (const r of rows) if (r.status === 'model' || 'pick' in r) {
      if (blocked(r)) stale.add(name)
      else if (name === 'Деньги по площадкам' ? !losses.size : name !== 'Общий бюджет' || r.sku)
        active.add(name)
    }
  }

  const issues = new Map<string, Insight>()
  const result = sections.map(({ name, rows }) => ({ name, rows: rows.map((r): Insight => {
    const plan = plans.has(name) && r.status === 'model'
    const buy = plan || 'pick' in r || /^(Закупить |Закупка:)/.test(r.title)
    const grow = /^Развивать|^Увеличить закупку/i.test(r.action)
    const summary = !r.sku && (
      (name === 'Общий бюджет' || name === 'Запас денег') && stale.has('Общий бюджет') ||
      name === 'Деньги по площадкам' && losses.size > 0)
    if ((buy || grow || (name === 'Запас денег' && r.status === 'model')) && (blocked(r) || summary)) {
      const detail = cash(r) ? 'Нет свободных денег сверх резерва.'
        : losses.has(key(r)) ? 'По товару подтверждён минус.' : 'Состав плана требует пересчёта.'
      const action = cash(r) ? 'Сначала сверьте платежи и восстановите резерв.'
        : 'Проверьте вклад по SKU и пересчитайте закупку.'
      const issue: Insight = { store: r.store, sku: r.sku, group: r.group, status: 'hold',
        title: 'Закупку и развитие отложить', amount: null, detail, action }
      issues.set(key(r), issue)
      return buy || summary ? { ...issue } : { ...r, action: issue.title + '. ' + action }
    }
    if (plan || 'pick' in r) {
      const detail = stale.has(name) ? r.detail.replace(/\nВесь план:[^\n]*?(?= Источник:|$)/m, '') : r.detail
      return { ...r, detail, action: active.size > 1 && !r.action.includes('Не складывайте')
        ? r.action + ' Отдельный сценарий. Не складывайте с другими планами.' : r.action }
    }
    return { ...r }
  }) }))
  if (active.size > 1) issues.set('plans', { title: 'Сравните сценарии отдельно', status: 'check',
    amount: null, detail: [...active].join(' · '), action: 'Выберите один план. Не складывайте расходы и вклад.' })
  return { sections: result, issues: [...issues.values()] }
}
