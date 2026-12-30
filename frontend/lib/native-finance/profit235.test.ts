import { profit } from './profit235'

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown): void {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки суммы.')
}

const result = profit(12005, 3000, 505, true)
check(result.net === 8500 && result.missing.length === 0, 'Неверная чистая прибыль.')
check(profit(-100, 25, 5, true).net === -130, 'Убыток нельзя обнулять.')
check(profit(0, 0, 0, true).net === 0, 'Подтверждённые нули допустимы.')

const gaps = [
  profit(null, 0, 0, true), profit(0, null, 0, true),
  profit(0, 0, null, true), profit(0, 0, 0, false),
]
for (const gap of gaps) {
  check(gap.net === null && gap.missing.length === 1 && /[а-яё]/i.test(gap.missing[0]),
    'Для каждого пробела нужна причина на русском языке.')
}
const all = profit(null, null, null, false)
check(all.net === null && new Set(all.missing).size === 4, 'Нужны все причины отсутствия результата.')

for (const bad of [NaN, Infinity, 0.5, Number.MAX_SAFE_INTEGER + 1]) {
  rejects(() => profit(bad, 0, 0, true))
  rejects(() => profit(0, bad, 0, true))
  rejects(() => profit(0, 0, bad, true))
}
rejects(() => profit(100, -1, 0, true))
rejects(() => profit(100, 0, -1, true))
rejects(() => profit(Number.MIN_SAFE_INTEGER, 0, 1, true))
