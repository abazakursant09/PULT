import { stats } from './stats231'
import type { Fact } from './types231'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const base: Fact = {
  supplier: 'А', article: '001', product: 'Чай', unit: 'шт', date: '2026-01-01',
  qty: 2, usable: 1, cost: 200, price: 100, days: 10, late: null,
}
const rows = stats([
  { ...base, supplier: 'Б', usable: 0 },
  base,
  { ...base, date: '2026-02-01', qty: 3, usable: 3, cost: 306, days: 3, late: 2 },
  { ...base, supplier: 'В', usable: 2, late: 0 },
])
check(rows.length === 3 && rows[0].perGood === 100 && rows[2].perGood === null, 'Сортировка и нулевой выход')
const a = rows[1]
check(a.supplier === 'А' && a.orders === 2 && a.qty === 5 && a.usable === 4 &&
  a.cost === 506 && a.perGood === 127, 'Стоимость годной единицы по суммарным затратам')
check(a.days === 7 && a.dated === 1 && a.late === 1, 'Медиана вверх и неизвестный срок')
check(rows[0].dated === 1 && rows[0].late === 0, 'В срок не означает неизвестный срок')

const [mixed] = stats([base, { ...base, usable: 0, days: 1 }, { ...base, usable: 2, days: 5, cost: 201 }])
check(mixed.days === 5 && mixed.perGood === 200, 'Нечётная медиана и затраты на полностью негодную партию')
check(stats([base, { ...base, article: '1' }, { ...base, product: 'чай' },
  { ...base, unit: 'уп' }, { ...base, supplier: 'а' }]).length === 5, 'Точные ключи')
check(stats([]).length === 0, 'Пустой список')

for (const change of [{ usable: 3 }, { days: -1 }, { late: -1 }, { cost: 1.5 }, { cost: Number.MAX_SAFE_INTEGER }]) {
  let rejected = false
  try { stats([base, { ...base, ...change }]) } catch (error) {
    rejected = error instanceof Error && /[а-я]/i.test(error.message)
  }
  check(rejected, 'Некорректные данные или переполнение должны вызвать русскую ошибку')
}
