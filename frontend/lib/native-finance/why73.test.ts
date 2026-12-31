import { why73 } from './why73'
import { plan67 } from './plan67'
import { drag70 } from './drag70'
import type { PulseShop } from './types'
import type { Insight } from './types250'

const periods = ['2026-07-01/2026-07-31', '2026-08-01/2026-08-31']
const store = 'test', sku = '42'
const shop: PulseShop = { id: store, market: 'ozon', label: 'Тест', revision: '2',
  count: 2, periods, lines: [], suggestions: {} }
const old = { sku, period: periods[0], qty: 2, amount: 42500, sales: 50000, freight: 6000,
  ads: 1500, complete: true, detail: '', missing: [], refs: ['Файл 1, лист 1, строка 4'] }
const item = { ...old, period: periods[1], sales: 45000, amount: 32599, freight: 10500,
  ads: 1901, previous67: old, refs: ['Файл 2, лист 1, строка 5'] }
const full = { ...shop, items66: [item] }
const input = { store, sku, market: 'ozon', period: periods[1], qty: 2, cost: 15000n,
  net: 2599n, previous: 12500n, sales: 45000n, ads: 1901n, missing: [], past: [] }
const plan = { name: 'План по товарам', rows: plan67([input]) }
const drag = { name: 'Потери ассортимента', rows: drag70([input]) }
const track: Insight = { store, sku, status: 'fact', amount: -9901n, title: 'Изменение вклада по SKU',
  detail: periods.join(' → ') + ': 125,00 ₽ → 25,99 ₽. Разница: −99,01 ₽. Причина изменения не установлена.',
  action: 'Разница не доказывает эффект решения.' }
const [result] = why73([full], [track], [plan, drag])
for (const part of ['продажи −50,00', 'доставка −45,00', 'реклама −4,01', 'Итого: −99,01',
  old.refs[0], item.refs[0], track.detail])
  if (!result.detail.includes(part)) throw Error('Нет подтверждения: ' + part)
if (result.amount !== track.amount || !result.action.includes(track.action) || track.detail.includes('XLSX'))
  throw Error('Изменён снимок или потеряна оговорка')
const incomplete = { ...full, items66: [{ ...item, ads: null }] }
const [partial] = why73([incomplete], [track], [drag])
if (!partial.detail.includes('остальные начисления −4,01') || partial.detail.includes('реклама'))
  throw Error('Неизвестный расход не равен нулю')
for (const shops of [[full, full], [{ ...full, market: 'yandex' }],
  [{ ...full, items66: [item, item] }], [{ ...full, items66: [{ ...item, refs: [] }] }],
  [{ ...full, items66: [{ ...item, amount: 32601 }] }]]) {
  if (why73(shops, [track], [plan])[0].detail !== track.detail) throw Error('Чужие или спорные данные')
}
for (const r of [{ ...track, amount: -9900n }, { ...track, status: 'hold' as const },
  { ...track, store: 'other' }, result])
  if (why73([full], [r], [plan])[0].detail !== r.detail) throw Error('Лишнее обогащение')
if (why73([full], [track], [plan, plan])[0].detail !== track.detail) throw Error('Повтор плана')
