import type { Receipt } from './audit230'
import { reliability } from './reliability232'

function receipt(name: string, id: string): Receipt {
  const lines = ['А', 'Б'].map(article => ({
    supplier: name, article, product: article, unit: 'шт', price: 100, minimum: 1,
    ref: id, qty: 5, good: 5, goods: 500, packing: 0,
  }))
  return {
    reference: id, order: { name, lines, goods: 1000, packing: 0, shipping: 0 },
    date: '2024-02-20', due: '2024-02-29', closed: '2024-02-29',
    received: [5, 5], bad: [0, 0], paid: 1000,
  }
}

function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const first = receipt('Север', '1')
first.closed = '2024-03-01'
first.received = [3, 4]
first.bad = [1, 2]
first.recovery = { replaced: [3, 3], refund: 0 }
const second = receipt('Север', '2')
second.bad = [0, 2]
const third = receipt('Север', '3')
const pending = { ...receipt('Север', '4'), closed: null, received: [0, 0] }
const rows = [first, second, pending, third, receipt('Юг', '5')]
const before = JSON.stringify(rows)
const stats = reliability(rows)
const north = stats.find(s => s.name === 'Север')
const south = stats.find(s => s.name === 'Юг')
check(stats.length === 2 && north?.orders === 3 && north.dated === 3, 'Считайте закрытые заказы, не строки.')
check(north?.late === 33 && north.short === 33 && north.bad === 67, 'Проверьте доли до возмещения.')
check(south?.orders === 1 && south.late === null && south.short === null && south.bad === null,
  'Недостаточная выборка поставщика.')
check(JSON.stringify(rows) === before, 'Исходные заказы изменились.')
check(reliability([pending]).length === 0, 'Открытый заказ не участвует в статистике.')

const undated = { ...third, due: null }
const [few] = reliability([first, second, undated])
check(few.dated === 2 && few.late === null && few.short === 33 && few.bad === 67,
  'Порог для просрочки должен проверяться отдельно.')
const [mixed] = reliability([first, second, undated, receipt('Север', '6')])
check(mixed.late === 33 && mixed.short === 25 && mixed.bad === 50, 'Неверные знаменатели долей.')
const [clean] = reliability(['7', '8', '9'].map(id => receipt('Юг', id)))
check(clean.late === 0 && clean.short === 0 && clean.bad === 0, 'Подтверждённые нули не заменяются на null.')

for (const invalid of [{ ...first, due: '2024-02-30' }, { ...first, bad: [4, 0] }]) {
  try {
    reliability([invalid])
  } catch (error) {
    if (error instanceof Error && /[а-яё]/i.test(error.message)) continue
    throw error
  }
  throw new Error('Ожидалась ошибка проверки приёмки.')
}
