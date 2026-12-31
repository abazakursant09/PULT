import { dates } from './dates229'
import type { Live } from './types229'
import type { Order } from './types228'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function row(name: string, date: string, due: string | null = null, closed: string | null = null): Live {
  const order: Order = {
    name, goods: 100, packing: 0, shipping: 0,
    lines: [{ supplier: name, article: 'A', product: 'P', unit: 'шт', price: 100,
      minimum: 1, ref: 'Тест', qty: 1, good: 1, goods: 100, packing: 0 }],
  }
  return { order, date, due, closed, paid: 0, received: [closed ? 1 : 0], bad: [0] }
}

const today = '2024-03-05'
const rows = [
  row('Б', '2024-02-01'),
  row('А', '2024-02-28'),
  row('А', '2024-02-01', '2024-02-02', '2024-02-03'),
  row('А', '2024-02-10', null, '2024-02-13'),
  row('А', '2024-02-27', '2024-02-29'),
  row('А', '2024-02-25', today),
]
const calendar = dates(rows, today)
check(calendar.map(r => r.index).join() === '4,1,5,0,2,3', 'Открытые по сроку, неизвестные, закрытые')
check(calendar[0].late === 5 && calendar[0].expected === '2024-02-29', 'Приоритет согласованного срока')
check(calendar[1].expected === '2024-03-02' && calendar[1].late === null, 'Медиана 2,5 дня без просрочки')
check(calendar[2].late === 0 && calendar[2].label.includes('сегодня'), 'Срок сегодня')
check(calendar[3].expected === null && calendar[3].late === null, 'Нет истории другого поставщика')
check(calendar[4].late === 1 && calendar[5].late === null, 'Просрочка до закрытия и только по договорённости')
check(rows[1].due === null && rows[0].order.name === 'Б', 'Не менять журнал')

const odd = dates([...rows, row('А', '2024-01-01', null, '2024-01-02')], today)
check(odd.find(r => r.index === 1)?.expected === '2024-03-01', 'Медиана трёх сроков')
check(dates([], today).length === 0, 'Пустой календарь')
for (const invalid of [row('А', '2023-02-29'), row('А', today, '2024-3-6'),
  row('А', today, null, '2024-03-04')]) {
  let rejected = false
  try { dates([invalid], today) } catch (error) {
    rejected = error instanceof Error && /[а-я]/i.test(error.message)
  }
  check(rejected, 'Некорректная дата должна вызвать ошибку на русском языке')
}
