import { bias88 } from './bias88'

function check(errors: bigint[], expected: bigint) {
  const original = [...errors]
  if (bias88(errors) !== expected || bias88([...errors].reverse()) !== expected)
    throw Error('Неверная поправка для ошибок: ' + original.join(', '))
  if (errors.some((value, i) => value !== original[i])) throw Error('Изменён порядок обучающих ошибок')
}

const huge = 10n ** 30n
check([], 0n)
check([100n], 0n)
check([0n, 50n], 0n)
check([-20n, 10n], 0n)
check([10n, -20n, 5n, -5n], 0n)
check([huge, 11n], 11n)
check([-huge, -12n], -12n)
check([25n, huge, 24n], 25n)
check([-24n, huge, -25n], -24n)
check([huge, 17n, 16n, 18n], 17n)
check([-huge, -17n, -16n, -18n], -17n)
check([huge, huge + 1n, huge + 2n], huge + 1n)
if (1000n + bias88([-100n, -100n]) !== 900n) throw Error('Знак поправки к прогнозу')
