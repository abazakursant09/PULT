import { payment } from './payment233'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const plans = payment(10_000, 365, 1000, 100, 200)
const [later, half, advance] = plans
check(plans.length === 3 && later.total === 10_941 && half.total === 10_970 && advance.total === 11_000,
  'Сортировка по полной стоимости')
check(later.now === 0 && later.later === 10_000 && later.fee === 200 && later.interest === 741,
  'Комиссия финансируется только после отсрочки')
check(half.now === 5000 && half.later === 5000 && half.fee === 100 && half.interest === 870,
  'Комиссия только на отсроченную половину')
check(advance.now === 10_000 && advance.later === 0 && advance.fee === 0 && advance.interest === 1000,
  'Годовая ставка для полной предоплаты')
for (const p of plans) {
  check(p.now + p.later === 10_000 && p.total === 10_000 + p.interest + p.fee, 'Без двойного учёта')
}

const beyond = payment(36500, 10, 1000, 20, 0)
check(beyond.map(p => p.interest).join() === '0,50,100', 'Нет отрицательных процентов')
const odd = payment(101, 0, 0, 30, 100)
check(odd[1].now === 51 && odd[1].later === 50 && odd[1].fee === 1, 'Нечётная сумма и полкопейки')
check(payment(1, 1, 0, 0, 0).every(p => p.total === 1), 'Нулевая ставка')
check(payment(0, 0, 0, 0, 0).every(p => p.total === 0), 'Нулевая сумма')
check(payment(5, 365, 1000, 0, 0).every(p => p.interest === 1), 'Округление процентов до копейки')
check(payment(100, 1, 0, 1, 500)[0].now === 100, 'При дорогой отсрочке выгоднее аванс')

function rejects(args: [number, number, number, number, number]) {
  try {
    payment(...args)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-я]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ от небезопасного расчёта')
}

for (let i = 0; i < 5; i++) {
  for (const invalid of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const args: [number, number, number, number, number] = [100, 10, 20, 5, 10]
    args[i] = invalid
    rejects(args)
  }
}
rejects([Number.MAX_SAFE_INTEGER, 365, 1, 0, 0])
