import { stress } from './stress235'

const bases = { sales: 1000, logistics: 200, returns: 300, purchase: 400, ads: 50 }
const rates = { sales: 1000, logistics: 500, returns: 200, purchase: 100, ads: 15_000 }
const zero = { sales: 0, logistics: 0, returns: 0, purchase: 0, ads: 0 }
const scenario = stress(150, bases, rates)
if (scenario.rows.map(row => row.loss).join() !== '100,10,6,4,75' ||
    scenario.loss !== 195 || scenario.result !== -45 ||
    !scenario.rows.every(row => /[а-я]/i.test(row.label))) {
  throw new Error('Неверное распределение потерь по факторам')
}
if (stress(-100, bases, zero).result !== -100) throw new Error('Расходы учтены повторно')

const tiny = stress(10, { ...zero, sales: 1, logistics: 1, ads: 1 },
  { ...zero, sales: 5000, logistics: 5000, ads: 4999 })
if (tiny.loss !== 2 || tiny.result !== 8) throw new Error('Неверное округление по факторам')

const max = Number.MAX_SAFE_INTEGER
const full = stress(max, { ...zero, sales: max }, { ...zero, sales: 10_000 })
if (full.loss !== max || full.result !== 0) throw new Error('Потеря точности')

function reject(...args: Parameters<typeof stress>): void {
  try {
    stress(...args)
  } catch (error) {
    if (error instanceof Error && /[а-я]/i.test(error.message)) return
  }
  throw new Error('Ожидалась ошибка проверки сумм или ставок')
}

reject(0, bases, { ...rates, sales: 10_001 })
reject(1.5, bases, rates)
for (const invalid of [-1, 0.25, NaN, Infinity, max + 1]) {
  reject(0, { ...bases, returns: invalid }, rates)
  reject(0, bases, { ...rates, purchase: invalid })
}
reject(0, { ...zero, ads: max }, { ...zero, ads: 20_000 })
reject(0, { ...zero, sales: max, ads: 1 }, { ...zero, sales: 10_000, ads: 10_000 })
reject(-max, bases, rates)
