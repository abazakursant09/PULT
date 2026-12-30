import { formatDriverMoney as rub } from './money'
import type { Quality76 } from './quality76'
import type { Insight } from './types250'

export function cost76(rows: Quality76[], store: string): Insight[] {
  const latest = new Map<string, Quality76[]>()
  for (const row of rows) {
    const group = latest.get(row.sku)
    if (!group || row.period > group[0].period) latest.set(row.sku, [row])
    else if (row.period === group[0].period) group.push(row)
  }

  const result: Insight[] = []
  for (const [sku, items] of latest) {
    const period = items[0].period
    const scope = { store, sku, group: 'Разбор', title: 'Полная стоимость возвратов по SKU' }
    const refs = [...new Set(items.flatMap(r => r.refs).filter(s => s.trim()))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const lots = new Map<string, { sold: number; returned: number }>()
    let validSales = true
    let reverse = 0n, damage = 0n, markdown = 0n, reimbursed = 0n
    let complete = true
    for (const row of items) {
      const key = JSON.stringify([row.supplier, row.lot])
      const lot = lots.get(key) ?? { sold: row.sold, returned: 0 }
      lot.returned++
      if (!Number.isSafeInteger(row.sold) || row.sold !== lot.sold || lot.returned > row.sold)
        validSales = false
      lots.set(key, lot)
      if (row.reverse === null || ![row.reverse, row.damage, row.markdown, row.reimbursed]
          .every(n => Number.isSafeInteger(n) && n >= 0)) {
        complete = false
        break
      }
      reverse += BigInt(row.reverse)
      damage += BigInt(row.damage)
      markdown += BigInt(row.markdown)
      reimbursed += BigInt(row.reimbursed)
    }
    if (!complete) {
      result.push({ ...scope, status: 'hold', amount: null,
        detail: period + ' · Не все расходы и возмещения подтверждены.' + source,
        action: 'Сверьте доставку, ущерб, уценку и возмещение расходов по каждому возврату.' })
      continue
    }
    const sales = validSales
      ? ' из ' + [...lots.values()].reduce((sum, lot) => sum + BigInt(lot.sold), 0n) + ' проданных шт. по указанным партиям'
      : '; продажи по партиям требуют сверки'
    const gross = reverse + damage + markdown
    const amount = gross - reimbursed
    result.push({ ...scope, status: 'fact', amount,
      detail: period + ' · Возвратов: ' + items.length + sales + '. ' +
        'Обратная доставка: ' + rub(reverse) + ', ущерб: ' + rub(damage) + ', уценка: ' + rub(markdown) +
        '. Расходы: ' + rub(gross) + '. Возмещено по расходам: ' + rub(reimbursed) +
        '. Итого после возмещения: ' + rub(amount) + '. Возврат выручки не включён.' + source,
      action: amount < 0n ? 'Сверьте превышение возмещений над расходами с актами по партиям.' :
        'Сопоставьте расходы с актами возврата и выплатами по этим партиям.' })
  }
  return result
}
