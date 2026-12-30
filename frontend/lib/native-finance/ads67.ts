import type { Input67 } from './input67'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

export function ads67(rows: Input67[]): Insight[] {
  const result: Insight[] = []
  const key = (r: Input67) => JSON.stringify([r.store, r.sku, r.period])
  const counts = new Map<string, number>()
  for (const row of rows) counts.set(key(row), (counts.get(key(row)) ?? 0) + 1)

  for (const row of rows) {
    const { store, sku, period, net, ads } = row
    const scope = { store, sku, group: 'Реклама' }
    const id = key(row)
    if (!counts.has(id)) continue
    const duplicate = counts.get(id)! > 1
    counts.delete(id)
    const gaps = new Set(row.missing.filter(s => s.trim()))
    if (duplicate) gaps.add('повтор строки SKU за период')
    if (!store?.trim() || !sku?.trim() || !period?.trim()) gaps.add('магазин, SKU и период')
    if (typeof ads !== 'bigint' || ads < 0n) gaps.add('расход на рекламу по SKU с учётом корректировок')
    if (typeof row.cost !== 'bigint' || row.cost < 0n) gaps.add('себестоимость единицы')
    if (typeof net !== 'bigint') gaps.add('итоговый вклад после затрат')
    if (gaps.size || typeof net !== 'bigint' || typeof ads !== 'bigint') {
      result.push({ ...scope, status: 'hold', amount: null, title: 'Лимит рекламы не подтверждён',
        detail: period + ': неполные или неоднозначные данные по товару.',
        action: 'Сверьте: ' + [...gaps].join('; ') + '.' })
      continue
    }

    // net already includes both ad spend and the cost of goods.
    const before = net + ads
    result.push({ ...scope, status: 'fact', amount: before, title: 'Вклад до расходов на рекламу',
      detail: period + ': до рекламы ' + rub(before) + ', расход ' + rub(ads) + ', после ' + rub(net) + '.',
      action: 'Для оценки кампании свяжите её расходы с выкупами. Продажи SKU сами по себе этого не доказывают.' })
    if (before < 0n) {
      result.push({ ...scope, status: 'hold', amount: null, title: 'Даже без рекламы вклад отрицательный',
        detail: period + ': при тех же продажах до нуля не хватает ' + rub(-before) + '.',
        action: 'Проверьте цену, закупку и удержания до нового рекламного теста.' })
      continue
    }
    result.push({ ...scope, status: 'model', amount: before, title: 'Предел затрат на рекламу по SKU',
      detail: period + ': всего ' + rub(before) + ' до нулевого вклада при тех же продажах и прочих затратах.',
      action: net < 0n ? 'Расход выше предела на ' + rub(-net) + '. Проверьте возможность сокращения.'
        : net === 0n ? 'Запаса нет. Не увеличивайте расход без проверки прироста выкупов.'
        : 'Запас до предела — ' + rub(net) + '. Перед увеличением бюджета проверьте прирост на контрольной группе.' })
  }
  return result
}
