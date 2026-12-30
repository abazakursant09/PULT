import { formatDriverMoney as rub } from './money'
import type { Quality76 } from './quality76'
import type { Insight } from './types250'

const clean = (text: string | null) => (text ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ')
const normalize = (text: string | null) => clean(text).toLocaleLowerCase('ru-RU')

export function voice76(rows: Quality76[], store: string): Insight[] {
  const latest = rows.reduce((last, r) => r.period > last ? r.period : last, '')
  const topics = new Map<string, Quality76[]>()
  for (const row of rows) {
    if (!latest || row.period !== latest) continue
    const key = JSON.stringify([row.sku, normalize(row.review)])
    const group = topics.get(key) ?? []
    group.push(row)
    topics.set(key, group)
  }

  const result: Insight[] = []
  for (const group of topics.values()) {
    const { sku, review } = group[0]
    const topic = clean(review)
    const refs = [...new Set(group.flatMap(r => r.refs).map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const scope = { store, sku, group: 'Разбор' }
    if (!topic) {
      result.push({ ...scope, status: 'hold', amount: null, title: 'Нет темы отзыва',
        detail: latest + ' · Без темы: ' + group.length + '.' + source,
        action: 'Сверьте отзывы с возвратами по этому SKU. Не подставляйте причину вместо темы.' })
      continue
    }

    const matched = group.filter(r => normalize(r.reason) === normalize(topic))
    const unknown = group.filter(r => !clean(r.reason)).length
    let amount: bigint | null = matched.length ? 0n : null
    for (const r of matched) {
      const { reverse, damage, markdown, reimbursed } = r
      if (reverse === null || ![reverse, damage, markdown, reimbursed].every(n => Number.isSafeInteger(n) && n >= 0)) {
        amount = null
        break
      }
      amount = (amount ?? 0n) + BigInt(reverse) + BigInt(damage) + BigInt(markdown) - BigInt(reimbursed)
    }
    const repeated = matched.length > 1
    result.push({ ...scope, amount, status: unknown === group.length ? 'hold' : 'check',
      title: (repeated ? 'Повторное совпадение' : group.length > 1 ? 'Повтор темы' : 'Тема отзыва') + ': ' + topic,
      detail: latest + ' · Тема в отзывах: ' + group.length + '. Совпадений с причиной в том же возврате: ' +
        matched.length + '. Без причины: ' + unknown + '.' +
        (amount === null ? '' : ' Потери по совпавшим возвратам: ' + rub(amount) + '.') +
        ' Совпадение формулировок не доказывает причину.' + source,
      action: repeated ? 'Сопоставьте акты и фото по этой теме. Проверьте, повторяется ли проблема в одной партии.'
        : matched.length ? 'Проверьте акт и фото возврата. Повтор совпадения пока не подтверждён.'
        : 'Сверьте причину в акте каждого возврата с текстом отзыва. Не относите расходы к теме.' })
  }
  return result
}
