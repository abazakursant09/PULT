import { test } from 'vitest'
import { documents586 } from './documents586'
import type { Insight } from './types250'

const old = '2026-04-01/2026-04-30', now = '2026-05-01/2026-05-31'
const base = { label: 'Учебный', periods: [old, now], revision: '1', count: 2, lines: [], suggestions: {} }
const wb = { ...base, id: 'w', market: 'wildberries', forms: {
  [old]: ['Сводка WB + Детализация WB'], [now]: ['Сводка WB', 'Сводка WB'],
} }
const oz = { ...base, id: 'o', market: 'ozon', forms: {
  [old]: ['Реализация Ozon'], [now]: ['Начисления Ozon'],
} }
const ym = { ...base, id: 'y', market: 'yandex', forms: {
  [old]: ['Заказы ЯМ', 'Взаиморасчёты ЯМ'], [now]: ['Стоимость услуг ЯМ'],
} }
const shops = [wb, oz, ym]
const row: Insight = { status: 'hold', store: 'w', title: '', action: '', detail: '', amount: null }
function check(value: unknown, message: string) {
  if (!value) throw Error(message)
}
const lines = (view: number, id: string) => documents586(view, shops, id)?.items.flatMap(i => i.lines).join(' ') ?? ''

test('проверяет комплект документов по площадке и периоду', () => {
  const a = lines(50, 'w')
  check(a.includes(now) && a.includes('Детализация WB') && !a.includes(old) && !a.includes('Сводка'), 'WB: только пробел')
  const b = lines(89, 'o')
  check(b.includes(old) && !b.includes(now) && b.includes('Начисления Ozon') && !b.includes('реализац'), 'Ozon: начисления')
  check(lines(13, 'y').includes('Стоимость услуг ЯМ') && !lines(13, 'y').includes(now), 'ЯМ: услуги')
  check(lines(16, 'y').includes('Заказы ЯМ') && !lines(16, 'y').includes(old), 'ЯМ: продажи')
})

test('учитывает магазин, статус и неоднозначность выбора', () => {
  check(documents586(42, shops, '')?.items.length === 3, 'Не объединять документы разных магазинов')
  check(documents586(50, shops, '', row)?.items[0].shop === wb, 'Приоритет магазина карточки')
  check(!documents586(50, shops, 'o', row), 'Конфликт магазина и фильтра')
  check(!documents586(50, [...shops, wb], 'w'), 'Неоднозначный ID')
  check(!documents586(50, [{...wb, market:'unknown'}], ''), 'Не угадывать площадку')
  for (const status of ['fact', 'model'] as const)
    check(!documents586(50, shops, '', {...row, status, amount:0n}), 'Не запрашивать формы для ' + status)
  check(!documents586(50, [{...oz,periods:[now]}], 'o', {...row,store:'o'}), 'Полный комплект при hold')
})

test('различает неизвестный состав, неверный период и пустой комплект', () => {
  check(!documents586(67, shops, '') && !documents586(150, shops, ''), 'Бюджет и неизвестный раздел')
  const unknown = documents586(42, [{...oz, forms:undefined}], '')!.items[0].lines
  check(unknown.every(s=>s.includes('не подтверждён') && !s.includes('форм нет')), 'Неизвестный состав')
  const invalid = documents586(42, [{...oz, periods:['2026-02-31/2026-03-01','не дата']}], '')!
  check(!invalid.items[0].lines.join('').includes('2026'), 'Не выводить выдуманный период')
  const empty = documents586(42, [{...oz, periods:[now,now], forms:{[now]:[]}}], '', {...row,store:'o',status:'check'})
  check(empty?.items[0].lines.length === 1 && empty.items[0].lines[0].includes('форм нет'), 'Один период, явный пробел')
})
