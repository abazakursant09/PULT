import { cash } from './cash233'

function check(args: Parameters<typeof cash>, limit: number, gap: number, day: number): void {
  const result = cash(...args)
  if (result.limit !== limit || result.gap !== gap || result.day !== day) {
    throw new Error('Неверный расчёт остатка: ' + JSON.stringify({ args, result }))
  }
}

check([1000, 200, 600, 400, 5, 2], 600, 0, 5)
check([1000, 200, 600, 400, 5, 5], 200, 0, 5)
check([1000, 200, 600, 400, 5, 6], 200, 0, 5)
check([1000, 200, 600, 900, 5, 0], 800, 0, 0)
check([1000, 200, 600, 600, 5, 1], 800, 0, 0)
check([100, 150, 20, 100, 2, 1], 0, 50, 0)
check([100, 50, 200, 90, 4, 1], 0, 60, 4)
check([100, 50, 200, 200, 0, 0], 0, 150, 0)
check([0, 0, 0, 0, 0, 0], 0, 0, 0)
check([Number.MAX_SAFE_INTEGER, 1, 1, 0, 3, 4], Number.MAX_SAFE_INTEGER - 2, 0, 3)

function reject(args: Parameters<typeof cash>): void {
  try {
    cash(...args)
  } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка проверки денежных сумм или дней')
}

for (let i = 0; i < 6; i++) {
  for (const value of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const args: Parameters<typeof cash> = [100, 10, 30, 50, 2, 3]
    args[i] = value
    reject(args)
  }
}
reject([0, Number.MAX_SAFE_INTEGER, 1, 0, 1, 2])
