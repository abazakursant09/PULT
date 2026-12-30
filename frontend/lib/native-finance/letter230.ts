import type { Order } from './types228'
import type { Live } from './types229'
import type { Doc, Issue } from './types230'

function count(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error('Проверьте количество и суммы в копейках.')
  return value
}

function rub(value: number): string {
  const digits = String(count(value)).padStart(3, '0')
  return digits.slice(0, -2) + ',' + digits.slice(-2) + ' ₽'
}

function text(value: string): string {
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) {
    throw new Error('Проверьте реквизиты претензии.')
  }
  return value.trim()
}

export function letter(row: Live, docs: Doc[], issues: Issue[][], open: number): string {
  const order: Order = row.order
  count(open)
  if (docs.length !== issues.length || row.received.length !== order.lines.length ||
      row.bad.length !== order.lines.length) throw new Error('Не совпадает число строк сверки.')

  const lines = ['Претензия поставщику: ' + text(order.name), 'Заказ от ' + text(row.date)]
  const discrepancies = new Set<string>()
  docs.forEach((doc, i) => {
    if (doc.supplier !== order.name || doc.orderId !== docs[0].orderId) {
      throw new Error('Документы относятся к разным поставщикам или заказам.')
    }
    if (doc.kind !== 'invoice' && doc.kind !== 'note') throw new Error('Неизвестный вид документа.')
    const title = (doc.kind === 'invoice' ? 'Счёт' : 'Накладная') + ' № ' + text(doc.number)
    for (const issue of issues[i]) {
      if (issue.row !== null && !count(issue.row)) throw new Error('Проверьте номер строки документа.')
      const position = issue.row === null ? '' : ', строка ' + issue.row
      const article = issue.article ? ', артикул ' + text(issue.article) : ''
      const excess = count(issue.excess) ? ' (превышение: ' + rub(issue.excess) + ')' : ''
      discrepancies.add(title + position + article + ': ' + text(issue.message) + excess)
    }
  })
  if (discrepancies.size) {
    lines.push('', 'Просим сверить расхождения и при необходимости исправить документы:',
      ...discrepancies, 'Расхождения в документах не включены в сумму претензии по приёмке.')
  }

  const physical: string[] = []
  let limit = 0
  if (row.closed) {
    order.lines.forEach((line, i) => {
      if (line.supplier !== order.name) throw new Error('В заказе указан другой поставщик.')
      const received = count(row.received[i])
      const bad = count(row.bad[i])
      const missing = count(line.qty) - received
      if (missing < 0 || bad > received) throw new Error('Проверьте приёмку и брак по строке заказа.')
      if (!missing && !bad) return
      limit = count(limit + count((missing + bad) * count(line.price)))
      const unit = text(line.unit)
      physical.push('Артикул ' + text(line.article) + ': недостача — ' + missing + ' ' + unit +
        ', брак среди полученных — ' + bad + ' ' + unit + '.')
    })
  }
  if (open > limit) throw new Error('Остаток претензии превышает подтверждённые расхождения приёмки.')
  if (physical.length) {
    lines.push('', 'По итогам приёмки от ' + text(row.closed!) + ':', ...physical)
    lines.push(open
      ? 'Просим согласовать урегулирование оставшейся части претензии по приёмке: ' + rub(open) + '.'
      : 'По приёмке неурегулированного остатка нет.')
  } else if (!row.closed) {
    lines.push('', 'Приёмка не завершена. Итоговая недостача не определена.')
  } else if (!discrepancies.size) {
    lines.push('', 'Расхождений не выявлено.')
  }
  return lines.join('\n')
}
