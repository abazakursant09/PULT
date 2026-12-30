import { withdraw } from './withdraw234'
import type { Day234 } from './types234'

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

function day(date: string, start: number, expense: number, income: number): Day234 {
  const low = start - expense
  return { date, start, expense, income, low, end: low + income, labels: [] }
}

const days = [day('2026-01-01', 1000, 100, 500), day('2026-01-02', 1400, 600, 900)]
const before = JSON.stringify(days)
const result = withdraw(days, 100, 150)
check(result.safe === 50 && result.projected === 550, 'Перепутаны гарантированный и прогнозный остатки.')
check(result.gap === 0 && result.date === '2026-01-02', 'Неверная дата минимума.')
check(JSON.stringify(days) === before, 'Календарь изменён.')

const short = withdraw([day('2024-02-29', 100, 120, 500)], 30, 40)
check(short.safe === 0 && short.projected === 0 && short.gap === 90,
  'Поступление после списания не устраняет внутридневной разрыв.')
const tie = withdraw([day('2026-01-01', 100, 0, 100), day('2026-01-02', 200, 100, 0)], 0, 0)
check(tie.safe === 0 && tie.projected === 100 && tie.date === '2026-01-01',
  'При равных минимумах нужна первая дата.')
const exact = withdraw(days, 300, 500)
check(exact.safe === 0 && exact.projected === 0 && exact.gap === 0, 'Резерв и план учтены повторно.')

rejects(() => withdraw([], 0, 0))
rejects(() => withdraw(days, -1, 0))
rejects(() => withdraw(days, 0, 0.5))
rejects(() => withdraw(days, Number.MAX_SAFE_INTEGER, 1))
rejects(() => withdraw([day('2025-02-29', 0, 0, 0)], 0, 0))
rejects(() => withdraw([days[0], days[0]], 0, 0))
rejects(() => withdraw([days[0], { ...days[1], start: 10 }], 0, 0))
rejects(() => withdraw([{ ...days[0], low: 1400 }], 0, 0))
rejects(() => withdraw([day('2026-01-01', 0, 1, 0)], Number.MAX_SAFE_INTEGER, 0))
