import { formatDriverMoney as rub } from './money'
import type { Action80, Fact80, Run80 } from './business80'
import type { Insight } from './types250'

const kinds = new Set(['Закупка', 'Реклама', 'Перемещение', 'Распродажа'])

function byId<T extends Fact80>(rows: T[]) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(row.id) ?? []
    group.push(row)
    groups.set(row.id, group)
  }
  return groups
}

function matches(a: Fact80, b: Fact80) {
  return a.id === b.id && a.store === b.store && a.sku === b.sku &&
    a.kind === b.kind && a.qty === b.qty
}

function samePlan(a: Action80, b: Action80) {
  return matches(a, b) && a.gain === b.gain && a.cost === b.cost && a.units === b.units &&
    a.warehouse === b.warehouse && a.source === b.source
}

function source(refs: string[]) {
  const unique = [...new Set(refs.map(s => s.trim()).filter(Boolean))]
  return unique.length ? ' Источник: ' + unique.join('; ') : ''
}

function comparison(plan: bigint, actual: bigint) {
  return 'Эффект после затрат: план ' + rub(plan) + ', факт ' + rub(actual) +
    ', отклонение ' + rub(actual - plan, true) + '.'
}

export function actual80(run: Run80): Insight[] {
  const plans = byId(run.selected)
  if (!plans.size) return []
  const facts = byId(run.facts)
  const lines: Insight[] = []
  const refs: string[] = []
  let expected = 0n, actual = 0n, count = 0
  for (const [id, actions] of plans) {
    const action = actions[0]
    const { store, sku, kind, qty } = action
    const group = facts.get(id) ?? []
    const fact = group[0]
    const planRefs = actions.flatMap(r => r.refs)
    const scope = { group: 'Разбор', store, sku, title: kind + ' · ' + sku + ' · ' + id }
    let reason = ''
    if (!id.trim() || !store.trim() || !sku.trim() || !kinds.has(kind) ||
        !Number.isSafeInteger(qty) || qty <= 0 || !Number.isSafeInteger(action.gain) ||
        actions.some(r => !samePlan(action, r)) || !source(planRefs))
      reason = 'План неполный или есть разные версии одного действия.'
    else if (!fact) reason = 'Нет подтверждения исполнения.'
    else if (group.some(r => !matches(action, r)))
      reason = 'Не совпадают магазин, SKU, вид действия или количество. Части не складываем.'
    else if (!Number.isSafeInteger(fact.gain) || group.some(r => r.gain !== fact.gain) ||
             !source(group.flatMap(r => r.refs)))
      reason = 'Фактическая сумма не подтверждена или расходится в документах.'

    const evidence = [...planRefs, ...group.filter(r => matches(action, r)).flatMap(r => r.refs)]
    refs.push(...evidence)
    if (reason) {
      lines.push({ ...scope, status: 'hold', amount: null, detail: reason + source(evidence),
        action: 'Сверьте план и документ об исполнении на весь объём по этому ID.' })
      continue
    }
    const p = BigInt(action.gain), f = BigInt(fact.gain)
    expected += p
    actual += f
    count++
    lines.push({ ...scope, status: 'fact', amount: f - p,
      detail: 'Количество: ' + qty + '. ' + comparison(p, f) + source(evidence),
      action: f < p ? 'Проверьте объём продаж и расходы до повтора действия.' :
        'Сопоставьте результат со следующим циклом. Причина изменения не установлена.' })
  }
  const complete = count === plans.size
  return [{ group: 'Разбор', title: 'Исполнение плана', status: complete ? 'fact' : 'hold',
    amount: complete ? actual - expected : null,
    detail: 'Сверено действий: ' + count + ' из ' + plans.size + '. ' +
      (complete ? comparison(expected, actual) : 'Общий итог не подтверждён.') + source(refs),
    action: complete ? 'Не прибавляйте отдельные строки к итогу.' : 'Проверьте действия без подтверждения.' },
    ...lines]
}
