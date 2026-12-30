import { priority351 } from './decision351'
import type { Insight } from './types250'

function check(store: string, sku: string, amount: bigint | null, title: string): Insight {
  return Object.freeze({ store, sku, amount, title, status: 'check', detail: 'Синтетика', action: 'Сверить отчёт' })
}

const first = check('wb', '01', -9007199254740993n, 'Изменение вклада')
const second = check('ozon', '01', -9007199254740992n, 'Изменение продаж')
const other = check('wb', '02', -1n, 'Начисления')
const duplicate = check('wb', '01', -400n, 'Ещё одна проверка')
const unknown = check('ym', '03', null, 'Затраты')
const positive = check('wb', '04', 99999999999999999n, 'Сверка')
const excluded: Insight[] = (['model', 'hold', 'fact'] as const).map(status => ({
  ...unknown, status, amount: -99999999999999999n,
}))
const lines = [unknown, duplicate, other, second, ...excluded, first, positive]
const original = lines.slice()
Object.freeze(lines)
for (const input of [lines, [...lines].reverse()]) {
  const result = priority351(input)
  if (result.length !== 3 || result[0] !== first || result[1] !== second || result[2] !== other) {
    throw Error('Нужны три исходные проверки разных пар магазин/SKU в порядке снижения потерь.')
  }
}
if (lines.some((line, i) => line !== original[i])) throw Error('Изменён порядок входных данных.')
if (priority351(excluded).length || priority351([]).length) throw Error('Допустимы только проверки.')
const only = priority351([unknown, ...excluded, unknown])
if (only.length !== 1 || only[0] !== unknown || only[0].amount !== null) throw Error('Нельзя переносить суммы.')

const a = check('a', '', null, 'А')
const b = check('a', '', null, 'Б')
const c = check('b', '', null, 'В')
for (const input of [[b, a, c], [c, a, b]]) {
  const result = priority351(input)
  if (result.length !== 2 || result[0] !== a || result[1] !== c) throw Error('Повтор магазина или нестабильный выбор.')
}
