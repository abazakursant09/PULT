import { claim466 } from './claim466'
import type { Insight } from './types250'

const charge: Insight = {
  store: 'ozon-01', sku: '001', status: 'check', amount: 12005n,
  title: 'Расхождение по логистике', detail: 'Проверьте тариф. Источник: Лист 1, строка 7.',
  action: 'Сверьте начисление.',
}
const [draft, extra] = claim466([charge, { ...charge }])
if (!draft || extra || draft.status !== 'check' || draft.amount !== null ||
    draft.store !== charge.store || draft.sku !== charge.sku ||
    !['ozon-01', '001', '120,05 ₽', charge.title, charge.detail].every(part => draft.detail.includes(part)) ||
    !draft.action.includes('не отправлен')) throw Error('Проверьте текст и однократный учёт суммы.')

const separate = claim466([charge, { ...charge, store: 'ozon-02' }, { ...charge, sku: '1' },
  { ...charge, title: 'Комиссия', detail: 'Файл 2, лист 1, строка 9' }])
if (separate.length !== 4 || separate.some(d => d.status !== 'check' || d.amount !== null)) {
  throw Error('Нельзя объединять разные магазины, SKU или статьи.')
}

function blocked(rows: Insight[]) {
  if (claim466(rows).some(d => d.status !== 'hold' || d.amount !== null || !d.action)) {
    throw Error('Недостаточно оснований для черновика.')
  }
}
for (const patch of [{ store: undefined }, { sku: ' ' }, { title: '' }, { detail: '' },
  { detail: 'Сумма изменилась.' }, { detail: 'Источник: нет.' }, { amount: null },
  { amount: 0n }, { amount: -1n }]) blocked([{ ...charge, ...patch }])
for (const status of ['hold', 'fact', 'model'] as const) blocked([{ ...charge, status }])
for (const patch of [{ amount: null }, { amount: 12006n }, { detail: '' },
  { detail: 'Источник: Лист 1, строка 8.' }]) {
  const conflict = { ...charge, ...patch }
  blocked([charge, conflict, charge])
  blocked([conflict, charge])
}
const mixed = claim466([charge, { ...charge, amount: null }, { ...charge, store: 'ozon-02' }])
const accepted = mixed.filter(d => d.status === 'check')
if (accepted.length !== 1 || accepted[0].store !== 'ozon-02') throw Error('Конфликт вышел за пределы магазина.')
blocked([draft])
if (claim466([]).length || charge.amount !== 12005n) throw Error('Проверьте пустой ввод и неизменность данных.')
