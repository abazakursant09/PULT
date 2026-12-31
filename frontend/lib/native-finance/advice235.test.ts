import { advice } from './advice235'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function rejects(run: () => unknown) {
  try { run() } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

const limited = advice(1000, 200, 300, 0, 500, 900)
check(limited.take === 300 && limited.retain === 500, 'План нельзя вычитать повторно.')
const profit = advice(1000, 200, 5000, 0, 500, 900)
check(profit.take === 800 && profit.retain === 0, 'Прогноз не увеличивает текущую прибыль.')
const stress = advice(1000, 200, 300, 1, 500, 900)
check(stress.take === 0 && stress.retain === 800 && stress.action.includes('дефицит'),
  'Дефицит имеет приоритет над выводом.')
const unknown = advice(null, 100, 500, 0, 0, 0)
check(unknown.take === null && unknown.retain === null, 'Прибыль неизвестна.')
const blocked = advice(null, 0, 0, 100, 0, 0)
check(blocked.take === 0 && blocked.retain === null && blocked.action.includes('дефицит'),
  'Даже при неизвестной прибыли дефицит запрещает вывод.')
for (const net of [-Number.MAX_SAFE_INTEGER, -1, 0, 99, 100]) {
  const result = advice(net, 100, 500, 0, 0, 0)
  check(result.take === 0 && result.retain === 0, 'Нельзя выводить больше прибыли.')
}
const noCash = advice(150, 10, 0, 0, 100, -5)
check(noCash.take === 0 && noCash.retain === 140 && noCash.action.includes('Пересмотрите'),
  'Не следует рекомендовать убыточный план.')
rejects(() => advice(NaN, 0, 0, 0, 0, 0))
rejects(() => advice(1, -1, 0, 0, 0, 0))
rejects(() => advice(1, 0, 0.5, 0, 0, 0))
rejects(() => advice(null, 0, 0, -1, 0, 0))
rejects(() => advice(1, 0, 0, 0, Infinity, 0))
rejects(() => advice(1, 0, 0, 0, 0, Number.MAX_SAFE_INTEGER + 1))
