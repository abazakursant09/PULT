import { repeat } from './repeat236'
import type { Risk236 } from './types236'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function risk(before: number, after: number, label = 'Показатель'): Risk236 {
  return { key: label, label, before, after, direction: after < before ? 'down' : 'up',
    loss: Math.abs(after - before), ref: 'Тест' }
}

const risks = [risk(1000, 800, 'Доход'), risk(1000, 1200, 'Расход')]
const initial = JSON.stringify(risks)
const separate = repeat(risks)
check(separate.length === 2 && separate[0].label === 'Доход' && separate[0].impact === 160 &&
  separate[1].label === 'Расход' && separate[1].impact === 240, 'Раздельные сценарии без суммирования')
check(separate.every(s => s.rate === 20), 'Положительный процент для обоих направлений')
check(JSON.stringify(risks) === initial, 'Исходные данные не меняются')

const [half, fractional, exact] = repeat([risk(2, 1), risk(32, 33), risk(30000, 20000)])
check(half.impact === 1, 'Половина копейки округляется вверх')
check(fractional.rate === 3.13, 'Половина сотой процента округляется вверх')
check(exact.rate === 33.33 && exact.impact === 6667, 'Эффект рассчитан до округления процента')

const fallback = repeat([risk(0, 25), risk(-5, 15), risk(10, -1), risk(10, 0)])
check(fallback.length === 3 && fallback[0].rate === null && fallback[0].impact === 25 &&
  fallback[1].rate === null && fallback[1].impact === 20, 'Абсолютная потеря и исключение отрицательной базы')
check(fallback[2].impact === 0 && fallback[2].rate === 100, 'Нулевая текущая база допустима')
check(repeat([]).length === 0, 'Нет рисков')

const large = repeat([risk(8_000_000_000_000_000, 6_000_000_000_000_000)])[0]
check(large.impact === 1_500_000_000_000_000 && large.rate === 25, 'Точное большое произведение')
for (const invalid of [risk(1.5, 2), risk(1, Number.MAX_SAFE_INTEGER + 1), risk(10000, 100000000000)]) {
  let rejected = false
  try {
    repeat([invalid])
  } catch (error) {
    rejected = error instanceof Error && /[А-Яа-я]/.test(error.message)
  }
  check(rejected, 'Ожидалась ошибка небезопасного расчёта')
}
