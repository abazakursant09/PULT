import { formatDriverMoney as rub } from './money'
import type { Quality76 } from './quality76'
import type { Insight } from './types250'

export function claim76(rows: Quality76[], store: string): Insight[] {
  const latest = rows.reduce((period, r) => r.period > period ? r.period : period, '')
  const lots = new Map<string, Quality76[]>()
  for (const row of rows) {
    if (row.period !== latest) continue
    const id = JSON.stringify([row.sku, row.period, row.supplier, row.lot])
    const group = lots.get(id) ?? []
    group.push(row)
    lots.set(id, group)
  }

  return Array.from(lots.values(), (items): Insight => {
    const { sku, period, supplier, lot, sold } = items[0]
    const scope = { store, sku, group: 'Разбор' }
    const refs = [...new Set(items.flatMap(r => r.refs.map(s => s.trim()).filter(Boolean)))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const label = period + ' · ' + supplier + ' · партия ' + lot
    if (!store.trim() || !sku.trim() || !supplier.trim() || !lot.trim() || !period.trim() ||
        !Number.isSafeInteger(sold) || sold < items.length || items.some(r =>
          r.sold !== sold || !r.refs.some(s => s.trim()) ||
          [r.reverse, r.damage, r.markdown, r.reimbursed].some(v => v === null || !Number.isSafeInteger(v) || v < 0))) {
      return { ...scope, status: 'hold', amount: null, title: 'Партия не сверена',
        detail: label + '.' + source, action: 'Сверьте поставщика, продажи партии, расходы и возмещения по актам.' }
    }

    let claim = 0n, unchecked = 0n
    for (const r of items) {
      const loss = BigInt(r.reverse!) + BigInt(r.damage) + BigInt(r.markdown) - BigInt(r.reimbursed)
      // A payment for one return cannot settle a different return.
      if (loss <= 0n) continue
      if (r.liable === true) claim += loss
      else unchecked += loss
    }
    const detail = label + '. Возвраты: ' + items.length + ' из ' + sold + ' шт. ' +
      'Не возмещено по актам с ответственностью поставщика: ' + rub(claim) + '.' +
      (unchecked ? ' Без подтверждения ответственности: ' + rub(unchecked) + ' — не включено.' : '') + source
    if (claim > 0n) {
      return { ...scope, status: 'fact', amount: claim, title: 'Основание для претензии по партии ' + lot,
        detail, action: 'Сверьте акты и расчёт с поставщиком перед отправкой. Претензия не отправлена.' }
    }
    return { ...scope, status: 'check', amount: null, title: 'Проверить партию ' + lot, detail,
      action: unchecked ? 'Проверьте ответственность по акту. Претензию не отправляйте.' :
        'Невозмещённых расходов нет. Проверьте сверку выплат, претензию не отправляйте.' }
  })
}
