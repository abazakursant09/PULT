import { formatDriverMoney as rub } from './money'
import { normalize } from './normalize237'
import type { Return75 } from './returns75'
import type { Insight } from './types250'

function adjacent(a: string, b: string) {
  try {
    const span = normalize([a, b], [])
    return span.beforeDays === span.afterDays &&
      Date.parse(b.slice(0, 10)) - Date.parse(a.slice(-10)) === 86400000
  } catch { return false }
}

function total(rows: Return75[], field: 'reverse' | 'refund' | 'compensation') {
  let sum = 0n
  for (const row of rows) {
    const value = row[field]
    if (value === null || !Number.isSafeInteger(value) || value < 0) return null
    sum += BigInt(value)
  }
  return sum
}

export function check75(previous: Return75[], current: Return75[], store: string): Insight[] {
  if (!store.trim() || (!previous.length && !current.length)) return []
  const a = previous[0]?.period, b = current[0]?.period
  const valid = adjacent(a, b) && previous.every(r => r.period === a) && current.every(r => r.period === b)
  const keys = new Map<string, Return75>()
  const conflicts = new Set<string>()
  const groups = new Map<string, [Return75[], Return75[]]>()
  for (const [index, rows] of [previous, current].entries()) {
    for (const row of rows) {
      const { sku, key } = row
      if (!groups.has(sku)) groups.set(sku, [[], []])
      if (!sku.trim() || !key.trim() || !row.refs.some(ref => ref.trim())) conflicts.add(sku)
      const old = keys.get(key)
      if (old) {
        if (old.sku !== sku || old.period !== row.period || old.reason !== row.reason ||
            old.reverse !== row.reverse || old.refund !== row.refund || old.compensation !== row.compensation ||
            JSON.stringify(old.missing) !== JSON.stringify(row.missing)) {
          conflicts.add(old.sku)
          conflicts.add(sku)
        }
        continue
      }
      keys.set(key, row)
      groups.get(sku)![index].push(row)
    }
  }

  return Array.from(groups, ([sku, [before, after]]): Insight => {
    const scope = { store, sku, group: 'Разбор' }
    const hold = (detail: string, action: string): Insight => ({
      ...scope, title: 'Возвраты не сверены', status: 'hold', amount: null, detail, action,
    })
    if (!valid) return hold('Нет двух соседних периодов равной длины.',
      'Проверьте даты и загрузите оба отчёта без пропусков.')
    if (conflicts.has(sku)) return hold('Не подтверждены источник или уникальность возврата.',
      'Сверьте ключи возвратов и строки обоих отчётов.')
    if (!before.length || !after.length) return hold('SKU есть только в одном отчёте. Это не подтверждает ноль возвратов.',
      'Проверьте полноту выгрузки за ' + (before.length ? b : a) + '.')
    const count = a + ' → ' + b + '. Возвраты: ' + before.length + ' → ' + after.length + '.'
    const x = total(before, 'reverse'), y = total(after, 'reverse')
    if (x === null || y === null) return hold(count + ' Не все расходы на обратную доставку подтверждены.',
      'Сверьте начисления за обратную доставку по каждому возврату.')

    // Компенсация может относиться к товару, а не к обратной доставке.
    const separate = (label: string, field: 'refund' | 'compensation') => {
      const left = total(before, field), right = total(after, field)
      return ' ' + label + ': ' + (left === null ? 'нет данных' : rub(left)) + ' → ' +
        (right === null ? 'нет данных' : rub(right)) + '.'
    }
    return { ...scope, title: 'Возвраты · ' + sku, status: 'fact', amount: y - x,
      detail: count + ' Обратная доставка: ' + rub(x) + ' → ' + rub(y) + ' (' + rub(y - x, true) + ').' +
        separate('Возврат денег', 'refund') + separate('Компенсации', 'compensation') +
        ' Это изменение расходов на доставку, не доказанный эффект действий.',
      action: 'Сверьте объём продаж и причины возвратов по документам.' }
  })
}
