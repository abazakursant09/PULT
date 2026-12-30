import type { Doc, Item } from './types230'

const fields = {
  invoice: ['счет', 'счет на оплату', 'номер счета'],
  note: ['накладная', 'товарная накладная', 'номер накладной'],
  supplier: ['поставщик', 'продавец', 'наименование поставщика'],
  orderId: ['заказ', 'заказа', 'номер заказа', 'id заказа', 'заказ покупателя'],
  article: ['артикул', 'артикул поставщика', 'арт', 'код товара'],
  unit: ['ед', 'ед изм', 'единица', 'единица измерения'],
  qty: ['количество', 'кол-во', 'кол во', 'кол'],
  price: ['цена', 'цена за единицу', 'цена за ед'],
  amount: ['сумма', 'стоимость', 'сумма строки'],
  total: ['итого', 'всего', 'итог', 'итого к оплате', 'всего к оплате', 'к оплате'],
}
type Field = keyof typeof fields
const columns = ['article', 'unit', 'qty', 'price', 'amount'] as const

function field(text: string): Field | undefined {
  const key = text.toLowerCase().replace(/ё/g, 'е').replace(/[.:]/g, ' ')
    .replace(/№/g, ' ').replace(/,?\s*(?:рублей|руб|₽)\s*$/, '').trim().replace(/\s+/g, ' ')
  return (Object.keys(fields) as Field[]).find(name => fields[name].includes(key))
}

function money(text: string, row: number): number {
  const match = /^(\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[,.](\d{1,2}))?(?:\s*(?:₽|руб\.?))?$/i.exec(text)
  if (!match) throw new Error('Некорректная денежная сумма, строка ' + row)
  const cents = Number(match[1].replace(/\s/g, '') + (match[2] ?? '').padEnd(2, '0'))
  if (!Number.isSafeInteger(cents)) throw new Error('Слишком большая сумма, строка ' + row)
  return cents
}

export function parse(rows: string[][]): Doc {
  if (!Array.isArray(rows)) throw new Error('Ожидаются строки документа.')
  let kind: Doc['kind'] | undefined
  let number = '', supplier = '', orderId = ''
  let header: (Field | undefined)[] | undefined
  let total: number | undefined
  let sum = 0
  const items: Item[] = []

  for (const [index, raw] of rows.entries()) {
    const row = index + 1
    if (!Array.isArray(raw) || raw.some(v => typeof v !== 'string')) {
      throw new Error('Ожидаются текстовые ячейки, строка ' + row)
    }
    const cells = raw.map(v => v.trim())
    const filled = cells.filter(Boolean)
    if (!filled.length) continue
    if (total !== undefined) throw new Error('Лишние данные после итога, строка ' + row)
    const tag = field(filled[0])
    if (!header) {
      if (filled.length === 2 && (tag === 'invoice' || tag === 'note')) {
        if (kind) throw new Error('Повтор номера или типа документа.')
        kind = tag
        number = filled[1]
      } else if (filled.length === 2 && tag === 'supplier') {
        if (supplier) throw new Error('Поставщик указан повторно.')
        supplier = filled[1]
      } else if (filled.length === 2 && tag === 'orderId') {
        if (orderId) throw new Error('Заказ указан повторно.')
        orderId = filled[1]
      } else {
        header = cells.map(field)
        if (columns.some(name => header!.filter(v => v === name).length !== 1)) {
          throw new Error('Проверьте реквизиты и обязательные столбцы, строка ' + row)
        }
      }
      continue
    }
    if (tag === 'total' && filled.length === 2) {
      total = money(filled[1], row)
      continue
    }
    const [article, unit, quantity, priceText, amountText] = columns.map(name => cells[header!.indexOf(name)])
    const qty = Number(quantity)
    if (!article || !unit || !/^\d+$/.test(quantity) || !Number.isSafeInteger(qty) || qty < 1) {
      throw new Error('Проверьте артикул, единицу и целое количество, строка ' + row)
    }
    const price = money(priceText, row)
    const amount = money(amountText, row)
    if (qty * price !== amount) throw new Error('Сумма не совпадает с количеством и ценой, строка ' + row)
    sum += amount
    if (!Number.isSafeInteger(sum)) throw new Error('Слишком большой итог документа.')
    items.push({ article, unit, qty, price, amount, row })
  }
  if (!kind || !number || !supplier || !orderId || !items.length || total === undefined) {
    throw new Error('Нужны номер документа, поставщик, заказ, товарные строки и итог.')
  }
  if (total !== sum) throw new Error('Итог документа не совпадает с суммой строк.')
  return { kind, supplier, number, orderId, items, total }
}
