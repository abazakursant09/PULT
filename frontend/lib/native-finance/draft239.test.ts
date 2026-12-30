import { back } from './back238'
import { claims } from './claims238'
import { draft } from './draft239'
import type { PulseShop } from './types'
import type { Finding } from './types238'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const shop: PulseShop = {
  id: 'shop-1', label: 'Тест', market: 'ozon', count: 1, revision: '1',
  periods: [], lines: [], suggestions: {},
}
const loss = { label: 'Недостача', sku: '001', status: 'open', reason: 'Сверено',
  amount: 9999, outstanding: 1234, refs: ['акт-1'] }
const source = { ...shop, losses218: { items: [loss] } }
const finding = claims(source, [])[0]
const text = draft(source, finding)
for (const fragment of ['Тест', 'shop-1', '001', 'акт-1', '12,34 ₽', 'сверить', 'ответ']) {
  check(!!text?.includes(fragment), 'Пропущено: ' + fragment)
}
check(draft(source, { ...finding, title: 'Подмена', detail: 'Подмена' }) === text,
  'Текст не берётся из переданного описания')

const changes: Partial<Finding>[] = [
  { id: 'иной' }, { sku: null }, { sku: '1' }, { ref: 'иной' }, { amount: 9999 },
  { level: 'signal' }, { level: 'change' }, { kind: 'fees' }, { kind: 'back' },
]
for (const change of changes) {
  check(draft(source, { ...finding, ...change }) === null, 'Несовпадение с подтверждённой записью')
}
check(draft({ ...source, id: 'shop-2' }, finding) === null, 'Другой магазин')
check(draft(shop, finding) === null, 'Нет актуального отчёта')
for (const change of [{ status: 'closed' }, { status: 'hold' }, { outstanding: 1233 }, { refs: [] }]) {
  const updated = { ...shop, losses218: { items: [{ ...loss, ...change }] } }
  check(draft(updated, finding) === null, 'Недостача больше не подтверждена в прежнем размере')
}

const first = { sku: '002', status: 'open', order: 'А', ref: 'строка-1', outstanding: 150 }
const second = { ...first, order: 'Б', ref: 'строка-2', outstanding: 251 }
const returns = { ...shop, returns219: { items: [first, second] } }
const repeated = back(returns, [])[0]
const reply = draft(returns, repeated)
check(!!reply?.includes('4,01 ₽') && reply.includes('Заказ А') && reply.includes('Заказ Б') &&
  reply.includes('строка-1') && reply.includes('строка-2'), 'Сверка по обоим заказам')
const changed = { ...shop, returns219: { items: [first, { ...second, status: 'closed' }] } }
check(draft(changed, repeated) === null, 'Один из возвратов закрыт')
