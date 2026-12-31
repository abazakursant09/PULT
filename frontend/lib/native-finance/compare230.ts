import type { Order } from './types228'
import type { Doc, Issue, Item } from './types230'

function amount(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error('Проверьте целые количества и суммы в копейках.')
  }
  return value
}

function key(line: { article: string; unit: string }): string {
  if (!line.article?.trim() || !line.unit?.trim()) throw new Error('Не указан артикул или единица измерения.')
  return JSON.stringify([line.article, line.unit])
}

export function compare(order: Order, doc: Doc, id: string): {
  issues: Issue[]; excess: number; quantities: number[] | null
} {
  if (!id?.trim() || !order.name?.trim() || doc.orderId !== id || doc.supplier !== order.name) {
    throw new Error('Поставщик или номер заказа не совпадает с документом.')
  }
  const expected = new Map<string, number>()
  order.lines.forEach((line, index) => {
    const k = key(line)
    if (expected.has(k)) throw new Error('В заказе повторяется артикул с той же единицей измерения.')
    if (!amount(line.qty)) throw new Error('Количество в заказе должно быть положительным.')
    amount(line.price)
    expected.set(k, index)
  })

  const issues: Issue[] = []
  const quantities = order.lines.map(() => 0)
  const seen = new Map<string, Item>()
  let eligible = doc.kind === 'note'
  let excess = 0
  function issue(item: Item, message: string, extra = 0) {
    eligible = false
    excess = amount(excess + amount(extra))
    issues.push({ article: item.article, row: item.row, message, excess: extra })
  }

  for (const item of doc.items) {
    const k = key(item)
    const qty = amount(item.qty)
    const price = amount(item.price)
    if (amount(qty * price) !== item.amount) throw new Error('Сумма строки не совпадает с количеством и ценой.')
    if (seen.has(k)) issue(item, 'Повтор строки документа по артикулу и единице измерения.')
    else seen.set(k, item)
    const index = expected.get(k)
    if (index === undefined) {
      issue(item, 'Лишняя позиция: в заказе нет такого артикула с этой единицей измерения.', item.amount)
      continue
    }
    const line = order.lines[index]
    // Only units still covered by the order can also carry a price difference.
    const covered = Math.min(qty, Math.max(0, line.qty - quantities[index]))
    quantities[index] = amount(quantities[index] + qty)
    if (qty > covered) issue(item, 'Количество превышает заказ.', (qty - covered) * price)
    if (price !== line.price) {
      issue(item, 'Цена отличается от заказа.', covered * Math.max(0, price - line.price))
    }
  }

  order.lines.forEach((line, index) => {
    if (quantities[index] >= line.qty) return
    const item = seen.get(key(line))
    issues.push({
      article: line.article, row: item?.row ?? null, excess: 0,
      message: item ? 'Количество меньше заказанного.' : 'Позиция заказа отсутствует в документе.',
    })
  })
  return { issues, excess, quantities: eligible ? quantities : null }
}
