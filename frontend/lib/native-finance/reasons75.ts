import { formatDriverMoney as rub } from './money'
import type { Return75 } from './returns75'
import type { Insight } from './types250'

function sum(rows: Return75[], field: 'refund' | 'reverse' | 'compensation'): bigint | null {
  let total = 0n
  for (const row of rows) {
    const value = row[field]
    if (value === null || !Number.isSafeInteger(value) || value < 0) return null
    total += BigInt(value)
  }
  return total
}

const money = (value: bigint | null) => value === null ? 'нет полной суммы' : rub(value)
const refs = (r: Return75) => r.refs.map(s => s.trim()).filter(Boolean)

export function reasons75(rows: Return75[], store: string): Insight[] {
  const unique = new Map<string, Return75>()
  const conflicts = new Set<string>()
  const groups = new Map<string, Return75[]>()
  for (const row of rows) {
    const key = row.key.trim()
    const prior = unique.get(key)
    if (prior && JSON.stringify(prior) === JSON.stringify(row)) continue
    if (prior) conflicts.add(key)
    else unique.set(key, row)
    const reason = row.reason?.trim() || null
    const id = JSON.stringify([row.sku, reason])
    const group = groups.get(id) ?? []
    group.push(row)
    groups.set(id, group)
  }

  const result: Insight[] = []
  for (const items of groups.values()) {
    const { sku } = items[0]
    const reason = items[0].reason?.trim()
    const sources = [...new Set(items.flatMap(refs))]
    const source = sources.length ? ' Источник: ' + sources.join('; ') : ''
    const scope = { store, sku, group: 'Разбор' }
    const conflict = items.some(r => conflicts.has(r.key.trim()))
    if (conflict || !store.trim() || !sku.trim() ||
        items.some(r => !r.key.trim() || !r.period.trim() || !refs(r).length)) {
      result.push({ ...scope, status: 'hold', amount: null,
        title: conflict ? 'Расхождение по ключу возврата' : 'Причина возврата не подтверждена',
        detail: 'Повтор по документам не установлен.' + source,
        action: conflict ? 'Сверьте SKU и строки с одним ключом возврата.' :
          'Найдите в отчёте магазин, SKU, период, номер возврата и указанную причину.' })
      continue
    }
    const refund = sum(items, 'refund')
    const reverse = sum(items, 'reverse')
    const compensation = sum(items, 'compensation')
    const amount = reverse
    const periods = [...new Set(items.map(r => r.period))].join(', ')
    const missing = [...new Set(items.flatMap(r => r.missing).filter(Boolean))]
    if(!reason){
      result.push({...scope,status:'check',title:'Причина не указана',amount,
        detail:periods+' · Связано возвратов: '+items.length+'. Общая причина не подтверждена.'+
          '\nОбратная доставка: '+money(reverse)+'. Возврат выручки: '+money(refund)+'.'+
          '\nКомпенсации с учётом сторно: '+money(compensation)+'. Не вычитаем их из доставки без назначения.'+source,
        action:'Откройте строки XLSX. Сопоставьте каждое отправление с актом возврата по товару. Два возврата сами по себе не доказывают повторение дефекта.'})
      continue
    }
    const repeated = items.length > 1
    result.push({ ...scope, amount, status: amount === null ? 'hold' : repeated ? 'check' : 'fact',
      title: (repeated ? 'Повторная причина: ' : 'Причина возврата: ') + reason,
      detail: periods + ' · Возвратов: ' + items.length + '. Возврат выручки: ' + money(refund) +
        '. Обратная доставка: ' + money(reverse) + '. Компенсации с учётом сторно: ' + money(compensation) +
        '. Компенсации показаны отдельно: они могут относиться к товару.' +
        (missing.length ? ' Не хватает: ' + missing.join('; ') + '.' : '') + source,
      action: amount === null ? 'Сверьте начисления за обратную доставку, выплаты и сторно по каждому возврату.' :
        repeated ? 'Сравните акты возврата по этой причине и проверьте, совпадают ли партии.' :
          'Проверьте, повторится ли эта причина в следующем отчёте.' })
  }
  return result
}
