import { conditions, rubles } from './conditions228'
import type { Input, Rate, Terms } from './types228'

function rejects(run: () => unknown): void {
  try {
    run()
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидалась ошибка проверки.')
}

for (const [raw, expected] of [
  ['0', 0], ['0,01', 1], ['1.2', 120], ['29.99', 2999], ['42', 4200],
  ['90071992547409,91', Number.MAX_SAFE_INTEGER],
] as const) {
  if (rubles(raw) !== expected) throw new Error('Неверная сумма: ' + raw)
}
for (const raw of ['', ' ', ' 1', '1 ', '1\n', '-1', '+2', '01', '.5', '2,', '1,234',
  '1.1.1', '1 000', '1e3', '0x10', 'NaN', 'Infinity', '90071992547409.92']) {
  rejects(() => rubles(raw))
}

const term: Terms = { minimum: 0, freight: 100, free: null, enabled: true }
const rate: Rate = { supplier: 'Север', article: '007', unit: 'шт', price: 199, minimum: 1, ref: 'Лист 1' }
const input: Input = { budget: 0, terms: { Север: term }, rates: [rate], needs: [] }
const before = JSON.stringify(input)
conditions(input)
if (JSON.stringify(input) !== before) throw new Error('Проверка изменила данные.')
conditions({
  ...input, budget: Number.MAX_SAFE_INTEGER, terms: { Север: { ...term, enabled: false, free: 0 } },
  rates: [rate, { ...rate, minimum: 10 }, { ...rate, article: '7' }, { ...rate, unit: 'кг' }],
})

for (const bad of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  rejects(() => conditions({ ...input, budget: bad }))
  for (const field of ['minimum', 'freight', 'free']) {
    rejects(() => conditions({ ...input, terms: { Север: { ...term, [field]: bad } } }))
  }
}
for (const bad of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
  rejects(() => conditions({ ...input, rates: [{ ...rate, price: bad }] }))
  rejects(() => conditions({ ...input, rates: [{ ...rate, minimum: bad }] }))
}
for (const field of ['supplier', 'article', 'unit', 'ref']) {
  rejects(() => conditions({ ...input, rates: [{ ...rate, [field]: ' ' }] }))
}
rejects(() => conditions({ ...input, terms: {} }))
rejects(() => conditions({ ...input, rates: [{ ...rate, supplier: 'toString' }] }))
rejects(() => conditions({ ...input, rates: [rate, { ...rate }] }))
rejects(() => conditions({ ...input, rates: [rate, { ...rate, ref: 'Лист 2', price: 1 }] }))
rejects(() => conditions({ ...input, terms: { Север: { ...term, enabled: 1 } } } as unknown as Input))
