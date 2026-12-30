import { check75 } from './check75'
import type { Return75 } from './returns75'

const a: Return75 = { sku: '001', period: '2024-02-27/2024-02-29', key: '1', reason: null,
  refund: 5000, reverse: 200, compensation: 30, missing: [], refs: ['Строка 1'] }
const b: Return75 = { ...a, period: '2024-03-01/2024-03-03', key: '2', reverse: 120,
  refund: null, compensation: null, missing: ['Компенсация'] }
const c = { ...b, key: '3', reverse: 110 }
const rows = check75([a, { ...a }], [b, c, b], 'А')
const first = rows[0]
if (rows.length !== 1 || first.store !== 'А' || first.sku !== '001' || first.status !== 'fact' ||
    first.amount !== 30n || !['1 → 2', '2,00', '2,30', '+0,30', 'нет данных', 'не доказанный'].every(s => first.detail.includes(s)))
  throw Error('Уникальные возвраты, изменение доставки отдельно от возмещения и компенсации.')
if (check75([a], [b], 'А')[0].amount !== -80n ||
    check75([a], [{ ...b, reverse: 200 }], 'А')[0].amount !== 0n)
  throw Error('Снижение и неизменная сумма.')

function held(before: Return75[], after: Return75[]) {
  const result = check75(before, after, 'А')
  if (!result.length || result.some(r => r.status !== 'hold' || r.amount !== null || !r.action))
    throw Error('При пропуске или конфликте нельзя подтверждать сумму.')
}
held([a], [])
held([], [b])
held([a], [{ ...b, sku: '002' }])
held([a], [b, { ...b, reverse: 111 }])
held([a], [b, { ...c, period: a.period }])
held([a], [b, { ...c, key: a.key, sku: '002' }])
for (const patch of [{ key: a.key }, { key: '' }, { refs: [] }, { reverse: null }, { reverse: 1.1 },
  { reverse: -1 }, { reverse: 2 ** 53 }, { period: '2024-03-02/2024-03-04' },
  { period: '2024-03-01/2024-03-04' }, { period: '2024-02-30/2024-03-03' }])
  held([a], [{ ...b, ...patch }])
const large = Number.MAX_SAFE_INTEGER
if (check75([a], [{ ...b, reverse: large }, { ...c, reverse: large }], 'А')[0].amount !== BigInt(large) * 2n - 200n)
  throw Error('Итог без потери копеек.')
if (check75([], [], 'А').length) throw Error('Пустой вход.')
