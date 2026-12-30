import { queue62 } from './queue62'
import type { Insight } from './types250'

function line(sku: string, amount: bigint | null, status: Insight['status'] = 'model'): Insight {
  return { store: 'А', sku, amount, status, group: 'План', title: 'Цена',
    detail: 'Расчёт по товару', action: 'Сверьте цену.' }
}

const price = line('01', 9007199254740992n)
const freight = { ...price, title: 'Доставка', amount: 9007199254740993n }
const other = { ...price, store: 'Б' }
const check = line('02', 300n, 'check')
const decline = line('03', -500n, 'fact')
const hold = line('04', null, 'hold')
const input = [hold, price, check, other, freight, decline, { ...freight },
  line('01', -99999999999999999n, 'fact'), line('02', 0n), line('03', -100n), line('04', null)]
const original = input.slice()
const result = queue62(input)
const expected = [freight, other, decline, check, hold]
if (result.length !== expected.length || expected.some((r, i) => result[i] !== r))
  throw Error('Один исходный вариант на магазин и SKU, затем проверки без модели')
if (input.some((r, i) => r !== original[i]) || freight.amount !== 9007199254740993n)
  throw Error('Нельзя менять порядок входа или складывать выгоды')

const tie = { ...price, title: 'Реклама' }
if (queue62([price, tie])[0] !== price || queue62([tie, price])[0] !== tie)
  throw Error('При равной выгоде сохраняется первый вариант')
const fallback = queue62([hold, check, decline, line('02', null, 'hold'), line('05', 1n, 'fact')])
if (fallback.length !== 3 || fallback[0] !== decline || fallback[1] !== check || fallback[2] !== hold)
  throw Error('Без сценариев нужны проверки, а не положительные факты')
const missing = { ...hold, sku: undefined }
if (queue62([missing, { ...missing }, { ...missing, detail: 'Нет отчёта' }]).length !== 2)
  throw Error('Разные основания без SKU нельзя объединять')
if (queue62([{ ...price, store: undefined }, line('', 100n), { ...check, title: 'Черновик запроса' },
  line('01', -1n), line('02', 0n), line('03', null)]).length || queue62([]).length)
  throw Error('Неподтверждённая выгода и черновики не входят в очередь')
