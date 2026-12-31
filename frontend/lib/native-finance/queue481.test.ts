import { queue481 } from './queue481'
import type { Insight } from './types250'

function line(sku: string, amount: bigint | null, status: Insight['status'] = 'check'): Insight {
  return { group: 'Разбор', store: 'А', sku, status, amount, title: 'Проверка ' + sku,
    detail: 'Строка отчёта', action: 'Сверьте начисление.' }
}

const small = line('001', -100n, 'fact')
const large = line('002', -9007199254740993n, 'fact')
const other = { ...small, store: 'Б', amount: -9007199254740992n }
const check = line('1', 999999999999999999n)
const hold = line('003', null, 'hold')
const input = [
  hold, check, line('001', 2000n), small, other, large, { ...large },
  { ...small, title: 'Повтор из другого раздела', amount: -40n },
  line('004', -5000n, 'model'), line('005', 300n, 'fact'),
  { ...large, sku: '006', group: 'Черновики' },
  { ...large, sku: '007', title: 'Черновик претензии' },
  { ...large, sku: '008', action: '  ' },
]
const original = input.slice()
const result = queue481(input)
const expected = [large, other, small, check, hold]
if (result.length !== 5 || expected.some((item, i) => result[i] !== item)) {
  throw Error('Очередь должна сохранять исходные задачи и приоритет подтверждённых минусов.')
}
if (input.some((item, i) => item !== original[i]) || small.amount !== -100n || large.detail !== 'Строка отчёта') {
  throw Error('Изменены исходные данные или сложены суммы.')
}
if (queue481(input.slice(8)).length || queue481([]).length) throw Error('Лишние задачи')
const ties = Array.from({ length: 8 }, (_, i) => line(String(i), 50n))
const top = queue481(ties)
if (top.length !== 5 || top.some((item, i) => item !== ties[i])) throw Error('Лимит и порядок при равенстве')
const store = { ...hold, sku: undefined }
if (queue481([store, { ...store }, hold]).length !== 2) throw Error('Проверка магазина и SKU смешаны')

const saving = { ...large, title: 'Экономия на доставке' }
const cheaper = { ...large, title: 'Изменение расходов на рекламу' }
const loss = { ...small, title: 'Снижение вклада по SKU' }
const ranked = queue481([saving, cheaper, check, loss])
if (ranked.length !== 2 || ranked[0] !== loss || ranked[1] !== check) {
  throw Error('Экономия и снижение расходов не являются убытком')
}
const statement = { ...store, title: 'Нет акта', detail: 'Склад 1' }
const second = { ...statement, detail: 'Склад 2' }
const tax = { ...statement, title: 'Не сверены налоги' }
const distinct = queue481([statement, second, tax, { ...statement }, { ...tax, group: 'План' }])
if (distinct.length !== 3 || distinct[0] !== statement || distinct[1] !== second || distinct[2] !== tax) {
  throw Error('Разные основания без SKU должны сохраниться, повтор задачи — нет')
}
