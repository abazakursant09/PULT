import { filter366 } from './filter366'
import type { Insight } from './types250'

function item(sku: string, amount: bigint | null): Insight {
  return { group: 'Разбор', store: 'Север', status: 'fact', sku, amount,
    title: 'Доставка', detail: 'Сверка отчёта', action: 'Проверьте тариф' }
}

const a = item('Ёлка-001', 123456789n)
const b = { ...item('Ёлка-0012', -25005n), store: 'Южный склад', title: 'Приёмка' }
const c = { ...item('00123', null), detail: 'Ёлка-001' }
const d = item('1234567', 0n)
const e = item('123 456', 900719925474099312n)
const lines = [a, b, c, d, e]

function expect(query: string, ...expected: Insight[]) {
  const actual = filter366(lines, query)
  if (actual.length !== expected.length || actual.some((line, i) => line !== expected[i])) {
    throw Error('Неверный результат или изменены ссылки: ' + query)
  }
}

expect('  \t ', ...lines)
expect('елКА-001', a, b, c)
expect('"елка-001"', a)
expect('«ЁЛКА-0012»', b)
expect('“00123”', c)
expect('"123"')
expect('""')
expect('ЮЖНЫЙ  склад', b)
expect('приемка', b)
expect('ОТЧЕТА', a, b, d, e)
expect('тариф', ...lines)
expect('1 234 567,89 ₽', a)
expect('1\u202f234\u00a0567.89', a)
expect('1234567,89', a)
expect('−250,05 ₽', b)
expect('-250.05', b)
expect('0,00 ₽', d)
expect('9 007 199 254 740 993,12 руб.', e)
expect('123456', d)
expect('123 456', e)
expect('1 234 567')
expect('001 23')
expect('"123456"')
expect('1234567', d)
