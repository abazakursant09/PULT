import { prioritize } from './prioritize238'
import type { Finding } from './types238'

function finding(sku: string, level: Finding['level'], amount: number): Finding {
  const kind = level === 'confirmed' ? 'claims' : 'shipping'
  return {
    id: JSON.stringify(['магазин', kind, sku]), kind, sku, level, amount,
    title: 'Сверить сумму', detail: 'Проверьте строку отчёта.', ref: 'Лист 1, строка 2', tab: 1,
  }
}

const confirmed = finding('01', 'confirmed', 1)
const change = finding('02', 'change', 100)
const signal = finding('03', 'signal', 9000)
const rows = [signal, finding('04', 'change', 100), change, confirmed,
  finding('05', 'change', 200), { ...confirmed }]
const before = JSON.stringify(rows)
for (const input of [rows, [...rows].reverse()]) {
  const result = prioritize(input)
  if (result.map(r => r.sku).join() !== '01,05,02,04,03' || result[0].amount !== 1) {
    throw new Error('Нарушен порядок приоритетов или повторная сумма учтена дважды.')
  }
}
if (JSON.stringify(rows) !== before || prioritize([]).length) {
  throw new Error('Проверьте неизменность исходных данных и пустой список.')
}

const variants: Partial<Finding>[] = [
  { amount: 101 }, { level: 'signal' }, { ref: 'Лист 2' }, { tab: 7 },
  { title: 'Другой заголовок' }, { detail: 'Другая причина' }, { sku: null }, { kind: 'fees' },
]
for (const variant of variants) {
  const other = { ...change, ...variant }
  const result = prioritize([change, other, signal, { ...change }, other])
  if (result.length !== 1 || result[0].id !== signal.id) {
    throw new Error('Противоречивые данные нельзя возвращать даже после повтора.')
  }
}

const invalid: Partial<Finding>[] = [
  { amount: 0 }, { amount: -1 }, { amount: 1.5 }, { amount: Number.MAX_SAFE_INTEGER + 1 },
  { amount: NaN }, { tab: 0 }, { tab: 8 }, { tab: 2.5 }, { ref: ' ' }, { id: '' },
  { title: '' }, { detail: ' ' }, { sku: '' },
]
for (const patch of invalid) {
  try {
    prioritize([{ ...signal, ...patch }])
  } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) continue
    throw error
  }
  throw new Error('Ожидалась ошибка проверки результата.')
}
