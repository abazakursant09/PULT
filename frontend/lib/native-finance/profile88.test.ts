import { profile88 } from './profile88'

function check(qty: number[], expected: string) {
  const before = qty.slice()
  const text = profile88(qty)
  if (!text.includes(expected) || qty.join() !== before.join()) throw Error(expected + ': ' + text)
}

for (const qty of [[], [10], [10, 30]]) check(qty, 'Короткая история')
check([0, 0, 0], 'Оценить спрос нельзя')
check([100, 110, 102, 105], 'Стабильные')
check([10, 12, 12, 16], 'Рост')
check([15, 10, 5], 'Снижение')
check([0, 20, 0, 30], 'Нестабильные')
for (const n of [-1, NaN, 1.5, Number.MAX_SAFE_INTEGER + 1]) check([10, n, 12], 'Проверьте')

const year = [10, 10, 15, 20, 12, 10, 8, 5, 6, 8, 10, 10]
check(year, 'Нестабильные')
check([...year, ...year.map(n => n * 2)], 'сезонности')
check([...year, ...year.slice(6), ...year.slice(0, 6)], 'Нестабильные')
check([...year, ...year.slice(1)], 'Нестабильные')
check(Array.from({ length: 24 }, (_, i) => i + 1), 'Рост')
check(Array(24).fill(10), 'Стабильные')
