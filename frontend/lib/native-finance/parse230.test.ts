import { parse } from './parse230'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function reject(rows: string[][]) {
  try {
    parse(rows)
  } catch (error) {
    check(error instanceof Error && /[а-яё]/i.test(error.message), 'Нужна русская ошибка')
    return
  }
  throw new Error('Принят некорректный документ: ' + JSON.stringify(rows))
}

const rows = [
  ['Счёт №', '001'], ['Поставщик', 'Бета'], ['Заказ', 'Z-1'],
  ['Артикул', 'Ед.', 'Количество', 'Цена', 'Сумма'],
  ['0002', 'шт.', '20', '90', '1800'], ['Итого', '1800'],
]
const invoice = parse(rows)
check(invoice.kind === 'invoice' && invoice.number === '001' && invoice.supplier === 'Бета' &&
  invoice.orderId === 'Z-1' && invoice.total === 180000, 'Реквизиты счёта')
const item = invoice.items[0]
check(item.article === '0002' && item.unit === 'шт.' && item.qty === 20 && item.price === 9000 &&
  item.amount === 180000 && item.row === 5, 'Номер строки и копейки')

const note = parse([
  ['Накладная №', '002'], ['Продавец:', 'Бета'], ['№ заказа', 'Z-1'],
  ['Цена, руб.', 'Кол-во', 'Арт.', 'Сумма, ₽', 'Ед. изм.'],
  ['500,05', '2', '0002', '1 000,10', 'шт.'], [],
  ['500.05', '2', '0002', '1000.1', 'шт.'], ['Всего', '', '', '2 000,20 ₽'],
])
check(note.kind === 'note' && note.total === 200020 && note.items.length === 2 &&
  note.items[1].row === 7 && note.items[1].price === 50005, 'Дубли и исходные номера строк')

for (let i = 0; i < rows.length; i++) reject(rows.filter((_, j) => i !== j))
for (let i = 0; i < 5; i++) {
  const copy = rows.map(row => [...row])
  copy[4][i] = ''
  reject(copy)
}
for (const price of ['-90', '90,001', '9e1', '9 0', 'NaN', '9007199254740992']) {
  reject([...rows.slice(0, 4), ['0002', 'шт.', '20', price, '1800'], rows[5]])
}
reject([...rows.slice(0, 4), ['0002', 'шт.', '20', '90', '1800,01'], ['Итого', '1800,01']])
reject([...rows.slice(0, 5), ['Итого', '1799,99']])
reject([...rows, rows[5]])
reject([...rows.slice(0, 3), [...rows[3], 'Цена'], ...rows.slice(4)])
