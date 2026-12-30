import { rank } from './rank236'
import type { Action236 } from './types236'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function action(id: string, priority: number, amount: number | null, title = id): Action236 {
  return { id, priority, amount, title, detail: 'Проверить', tab: 0 }
}

const input = [
  action('а', 1, 999), action('б', 2, 5), action('в', 2, 50),
  { ...action('а', 3, null), tab: 7 }, action('г', 2, 0), action('в', 2, 10),
]
const before = JSON.stringify(input)
const top = rank(input)
check(top.map(a => a.id).join() === 'а,в,б', 'Нарушен порядок трёх уникальных действий.')
check(top[0].tab === 7 && top[1].amount === 50, 'Выбран слабый дубль.')
top[0].title = 'Изменено'
check(JSON.stringify(input) === before, 'Изменены исходные действия.')
check(rank([]).length === 0, 'Пустой список должен остаться пустым.')

const ties = [action('1', 1, null), action('2', 1, 0, 'Я'), action('3', 1, 0, 'А')]
check(rank(ties).map(a => a.id).join() === '3,2,1', 'Ноль должен быть выше неизвестной суммы.')
const equal = [action('в', 1, 1, 'Тест'), action('а', 1, 1, 'Тест')]
check(rank(equal)[0].id === 'в', 'Порядок равных действий должен сохраняться.')

for (const invalid of [{ tab: -1 }, { tab: 8 }, { tab: 0.5 }, { amount: 1.5 },
  { amount: Number.MAX_SAFE_INTEGER + 1 }, { priority: NaN }, { id: ' ' }]) {
  let rejected = false
  try {
    rank([...input, { ...input[0], ...invalid }])
  } catch (error) {
    rejected = error instanceof Error && /[а-яё]/i.test(error.message)
  }
  check(rejected, 'Некорректное действие не отклонено.')
}
