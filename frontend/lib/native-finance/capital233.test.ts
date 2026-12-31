import { capital } from './capital233'

type Args = Parameters<typeof capital>

function check(args: Args, interest: number, storage: number): void {
  const result = capital(...args)
  if (result.interest !== interest || result.storage !== storage || result.total !== interest + storage) {
    throw new Error('Неверный расчёт процентов или хранения: ' + args.join(', '))
  }
}

function rejects(args: Args): void {
  try {
    capital(...args)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка расчёта.')
}

const max = Number.MAX_SAFE_INTEGER
check([100_000, 2, 365, 1250, 3], 12_500, 2190)
check([1_824_999, 0, 1, 1, 0], 0, 0)
check([1_825_000, 0, 1, 1, 0], 1, 0)
check([1, 3, 365, 5000, 2], 1, 2190)
check([0, 4, 7, 1000, 5], 0, 140)
check([max, max, 0, max, max], 0, 0)
check([max, 0, 365, 10_000, 0], max, 0)
check([max, 0, 365, 5000, 0], 4_503_599_627_370_496, 0)
check([0, max, 1, 0, 1], 0, max)
rejects([max, 0, 366, 10_000, 0])
rejects([0, max, 2, 0, 1])
rejects([1_825_000, max, 1, 1, 1])

for (const bad of [-1, 0.5, NaN, Infinity, max + 1]) {
  for (let i = 0; i < 5; i++) {
    const args: Args = [0, 0, 0, 0, 0]
    args[i] = bad
    rejects(args)
  }
}
