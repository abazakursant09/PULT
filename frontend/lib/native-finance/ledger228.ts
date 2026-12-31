import type { Order } from './types228'

export type Record228 = { order: Order; date: string; received: number[] }

function integer(value: number, min = 0): boolean {
  return Number.isSafeInteger(value) && value >= min
}

function text(value: string): boolean {
  return typeof value === 'string' && value.trim().length > 0
}

function checkDate(date: string): void {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) {
    throw new Error('Укажите корректную дату заказа в формате ГГГГ-ММ-ДД.')
  }
}

function orderKey(order: Order): string {
  if (!order || !text(order.name) || !Array.isArray(order.lines) || !order.lines.length ||
      !integer(order.goods) || !integer(order.packing) || !integer(order.shipping) ||
      !integer(order.goods + order.packing + order.shipping)) {
    throw new Error('Проверьте поставщика, состав и суммы заказа.')
  }
  let goods = 0
  let packing = 0
  const articles = new Set<string>()
  const keys: string[] = []
  for (const line of order.lines) {
    if (!line || line.supplier !== order.name || !text(line.article) || !text(line.unit) ||
        !text(line.product) || typeof line.ref !== 'string' || !integer(line.price) ||
        !integer(line.minimum) || !integer(line.qty, 1) || !integer(line.good) ||
        line.good > line.qty || !integer(line.goods) || !integer(line.packing) ||
        line.goods !== line.qty * line.price) {
      throw new Error('Проверьте данные строки заказа.')
    }
    const article = JSON.stringify([line.article.trim(), line.unit.trim()])
    if (articles.has(article)) throw new Error('Повтор артикула с той же единицей измерения.')
    articles.add(article)
    goods += line.goods
    packing += line.packing
    keys.push(JSON.stringify([line.article, line.unit, line.product, line.price, line.minimum,
      line.qty, line.good, line.goods, line.packing]))
  }
  if (goods !== order.goods || packing !== order.packing) {
    throw new Error('Суммы товаров или упаковки не совпадают со строками заказа.')
  }
  return JSON.stringify([order.name, order.goods, order.packing, order.shipping, keys.sort()])
}

function checkHistory(history: Record228[]): Set<string> {
  if (!Array.isArray(history)) throw new Error('Некорректный журнал заказов.')
  const seen = new Set<string>()
  for (const entry of history) {
    if (!entry) throw new Error('Повреждена запись журнала.')
    checkDate(entry.date)
    const key = orderKey(entry.order)
    if (seen.has(key)) throw new Error('В журнале повторяется заказ.')
    seen.add(key)
    if (!Array.isArray(entry.received) || entry.received.length !== entry.order.lines.length) {
      throw new Error('Число строк приёмки не совпадает с заказом.')
    }
    for (const [i, qty] of entry.received.entries()) {
      if (!integer(qty) || qty > entry.order.lines[i].qty) {
        throw new Error('Принятое количество должно быть целым от нуля до заказанного.')
      }
    }
  }
  return seen
}

export function validate(history: Record228[]): void {
  checkHistory(history)
}

export function record(history: Record228[], order: Order, date: string): Record228[] {
  const seen = checkHistory(history)
  checkDate(date)
  if (seen.has(orderKey(order))) return history
  const snapshot = { ...order, lines: order.lines.map(line => ({ ...line })) }
  return [...history, { order: snapshot, date, received: snapshot.lines.map(() => 0) }]
}

export function receive(history: Record228[], index: number, line: number, qty: number): Record228[] {
  validate(history)
  if (!integer(index) || index >= history.length) throw new Error('Заказ не найден.')
  const entry = history[index]
  if (!integer(line) || line >= entry.order.lines.length) throw new Error('Строка заказа не найдена.')
  if (!integer(qty) || qty > entry.order.lines[line].qty) {
    throw new Error('Принятое количество должно быть целым от нуля до заказанного.')
  }
  const received = entry.received.slice()
  received[line] = qty
  const next = history.slice()
  next[index] = { ...entry, received }
  return next
}
