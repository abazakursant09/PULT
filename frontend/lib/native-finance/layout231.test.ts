import { learn, normalize } from './layout231'
import { parse } from './parse230'

function equal(actual: unknown, expected: unknown): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error('Результат не совпадает.')
}

function rejects(run: () => unknown): void {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ в применении шаблона.')
}

const header = ['№', 'Тариф', 'Код', '', 'Объём', 'К оплате за позицию', 'Мера']
const rows = [
  ['Счёт', '001'], ['Продавец:', '', 'Север'], ['Заказ', '07'], [],
  header, ['1', '12,50', '0004', '', '2', '25', 'шт'], ['Итого', '25'],
]
const original = JSON.stringify(rows)
const columns = [2, 6, 4, 1, 5]
const layout = learn(rows, 'Север', columns)
columns[0] = 0
equal(layout.columns, [2, 6, 4, 1, 5])
if (layout.headers === header) throw new Error('Шаблон должен хранить копию заголовка.')
const result = normalize(rows, layout)
equal(result[4], ['№', 'Цена', 'Артикул', '', 'Количество', 'Сумма', 'Единица'])
equal(result.filter((_, i) => i !== 4), rows.filter((_, i) => i !== 4))
equal(JSON.stringify(rows), original)
equal(parse(result).items, [{ article: '0004', unit: 'шт', qty: 2, price: 1250, amount: 2500, row: 6 }])
equal(normalize([['Поставщик', 'Север'], header], layout)[1], result[4])

for (const bad of [[2, 6, 4, 1], [2, 6, 4, 1, 1], [2, 6, 3, 1, 5], [2, 6, -1, 1, 5],
                   [2, 6, 4.5, 1, 5], [2, 6, 8, 1, 5]]) {
  rejects(() => learn(rows, 'Север', bad))
}
for (const changed of [[...header, ''], ['Номер', ...header.slice(1)],
                       ['№', 'Тариф ', ...header.slice(2)]]) {
  rejects(() => normalize([['Поставщик', 'Север'], changed], layout))
}
for (const bad of [[header], [['Продавец', 'север'], header], [['Поставщик', 'Юг'], header],
                   [['Поставщик', 'Север'], ...rows], [...rows, header]]) {
  rejects(() => normalize(bad, layout))
}
for (const extra of ['Код', 'ЦЕНА, руб.', 'Кол-во', 'Стоимость']) {
  rejects(() => learn([['Поставщик', 'Север'], [...header, extra]], 'Север', layout.columns))
}
