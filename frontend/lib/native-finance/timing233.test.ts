import { capital } from './capital233'
import { timing } from './timing233'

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
  throw new Error('Ожидалась ошибка расчёта срока закупки.')
}

const holding = capital(30000, 3, 10, 1200, 5).total
const atLimit = timing(10000, 10500, 3, 10, 10, 1200, 5)
check(atLimit.holding === holding && atLimit.benefit === 1500 - holding,
  'Стоимость хранения и капитала вычитается один раз за всю партию.')
check(atLimit.canWait, 'Ожидание допустимо до границы запаса включительно.')
const late = timing(10000, 9800, 3, 10, 9, 1200, 5)
check(!late.canWait && late.benefit === -600 - holding, 'Падение цены не отменяет риск дефицита.')
const now = timing(100, 100, 1, 0, 0, 0, 0)
check(now.canWait && now.holding === 0 && now.benefit === 0, 'Ошибка при нулевом горизонте.')

for (let i = 0; i < 7; i++) {
  for (const invalid of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const args: Parameters<typeof timing> = [100, 120, 2, 3, 4, 500, 1]
    args[i] = invalid
    rejects(() => timing(...args))
  }
}
rejects(() => timing(Number.MAX_SAFE_INTEGER, 1, 2, 1, 1, 0, 0))
rejects(() => timing(1, Number.MAX_SAFE_INTEGER, 2, 1, 1, 0, 0))
