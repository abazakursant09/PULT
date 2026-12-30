import { obligations } from './obligations234'
import type { Live } from './types229'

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
  throw new Error('Ожидалась ошибка проверки платежей.')
}

function sample(name: string): Live {
  return {
    date: '2024-02-01', due: '2024-04-01', closed: null, paid: 450, received: [0], bad: [0],
    order: {
      name, goods: 1000, packing: 20, shipping: 80,
      lines: [{ supplier: name, article: '001', unit: 'шт', product: 'Чай', ref: 'Прайс',
        qty: 5, good: 5, price: 200, minimum: 1, goods: 1000, packing: 20 }],
    },
  }
}

const today = '2024-02-29'
const row = sample('Север')
const [bill] = obligations([row], today)
check(bill.date === today && bill.amount === 650 && bill.kind === 'bill' &&
  bill.label.includes('Север') && bill.label.includes('без графика'), 'Нельзя использовать срок поставки.')
check(obligations([{ ...row, paid: 1100 }], today).length === 0, 'Оплаченный заказ исключается.')

const scheduled = { ...row, schedule234: [
  { date: '2024-03-10', amount: 500 },
  { date: '2024-02-10', amount: 300 },
  { date: '2024-02-20', amount: 300 },
] }
const before = JSON.stringify(scheduled)
const events = obligations([scheduled, sample('Юг')], today)
check(events.length === 3 && new Set(events.map(e => e.id)).size === 3, 'Нужны отдельные платежи.')
check(events[0].date === today && events[0].amount === 150 &&
  events[0].label.includes('просрочено') && events[0].label.includes('2024-02-20'),
  'Аванс должен закрывать ранние платежи первым.')
check(events[2].date === '2024-03-10' && events[2].amount === 500, 'Изменён будущий платёж.')
check(JSON.stringify(scheduled) === before, 'Исходный график изменён.')
const current = obligations([{ ...row, schedule234: [{ date: today, amount: 1100 }] }], today)
check(current[0].amount === 650 && !current[0].label.includes('просрочено'), 'Сегодня ещё не просрочка.')

for (const amount of [650, 1101, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1]) {
  rejects(() => obligations([{ ...row, schedule234: [{ date: today, amount }] }], today))
}
rejects(() => obligations([{ ...row, paid: 1101 }], today))
rejects(() => obligations([], '2024-02-30'))
rejects(() => obligations([{ ...row, paid: 1100, schedule234: [{ date: '2024-2-1', amount: 1100 }] }], today))
