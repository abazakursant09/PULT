import { evidence586 } from './empty586'
import type { PulseShop } from './types'
import type { Insight } from './types250'

type Shop = PulseShop & { forms?: Record<string, string[]> }
type Evidence = NonNullable<ReturnType<typeof evidence586>>
type Suggestion = { shop: Shop; lines: string[] }

// Canonical labels from native_intake / owner_pulse._forms, as in inventory71.
// These are checks on the accepted set, not a diagnosis of why a calculation stopped.
function required(market: string, evidence: Evidence) {
  switch (market) {
    case 'wildberries': return ['Сводка WB', 'Детализация WB']
    case 'ozon': return ['Начисления Ozon']
    case 'yandex':
      if (evidence === 'charges') return ['Стоимость услуг ЯМ']
      if (evidence === 'sales') return ['Заказы ЯМ', 'Взаиморасчёты ЯМ']
      return ['Заказы ЯМ', 'Взаиморасчёты ЯМ', 'Стоимость услуг ЯМ']
  }
}

const reason: Record<Evidence, string> = {
  inventory: 'Сверка комплекта отчётов',
  returns: 'Сверка возвратов с продажами и обратной доставкой',
  charges: 'Проверка начислений и удержаний',
  sales: 'Проверка продаж по товарам',
  contribution: 'Сверка продаж, возвратов и расходов',
}

function validPeriod(value: string) {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/.test(value)) return false
  const [start, end] = value.split('/')
  return start <= end && [start, end].every(day => {
    const date = new Date(day)
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day
  })
}

function missing(shop: Shop, forms: string[], period: string) {
  const source = shop.forms
  const accepted = source && Object.prototype.hasOwnProperty.call(source, period) ? source[period] : null
  if (!Array.isArray(accepted) || !accepted.every(name => typeof name === 'string' && name.trim()))
    return null
  const names = new Set(accepted.flatMap(name => name.split('+').map(part => part.trim())))
  return forms.filter(name => !names.has(name))
}

export function documents586(view: number, shops: Shop[], selected: string, active?: Insight) {
  const evidence = evidence586(view)
  if (!evidence || active && active.status !== 'hold' && active.status !== 'check') return
  if (selected && active?.store && selected !== active.store) return
  const target = active?.store ?? selected
  const items: Suggestion[] = []
  const ids = new Set<string>()
  const duplicates = new Set<string>()
  for (const { id } of shops) {
    if (ids.has(id)) duplicates.add(id)
    ids.add(id)
  }
  for (const shop of shops) {
    if (!shop.id.trim() || duplicates.has(shop.id) || target && shop.id !== target) continue
    const forms = required(shop.market, evidence)
    if (!forms) continue
    const lines: string[] = []
    const checklist = forms.map(name => '«' + name + '»').join(', ')
    const periods = new Set(shop.periods.filter(validPeriod))
    for (const period of periods) {
      const absent = missing(shop, forms, period)
      if (absent === null) {
        if (active?.status !== 'check')
          lines.push(period + ': состав не подтверждён. Проверьте наличие: ' + checklist + '.')
      } else if (absent.length) {
        lines.push(period + ': среди принятых форм нет ' + absent.map(name => '«' + name + '»').join(', ') + '.')
      }
    }
    if (!periods.size && active?.status !== 'check')
      lines.push('Уточните период выгрузки и проверьте наличие: ' + checklist + '.')
    if (lines.length) items.push({ shop, lines })
  }
  if (items.length) return { title: reason[evidence], items }
}
