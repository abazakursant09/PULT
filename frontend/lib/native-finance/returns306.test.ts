import { returns306 } from './returns306'
import type { ProfitPeriod, PulseShop } from './types'
import type { Entry } from './types250'

const shop: PulseShop = { id: 's1', label: 'Тест', market: 'ozon', revision: '1', count: 2,
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], lines: [], suggestions: {} }
const a: ProfitPeriod = { qty: 10, sales: 5000, refunds: -100, previous: 2, current: 0,
  delivery: 40, fee: 0, ads: 0, other: 0 }
const b = { ...a, qty: 6, previous: 3, current: 1, refunds: -450 }
function entry(sku: string, current = b, previous = a, store = shop): Entry {
  return { shop: store, row: { item: { sku, unit: 'шт.', net: false, pair: [previous, current] },
    ready: true, cost: 100n, before: 1000n, after: 900n },
    points: [previous, current].map((p, i) => ({ ...p, period: store.periods[i],
      contribution: 900n, cost: 100n })), outcomes: [] }
}
function run(...entries: Entry[]) {
  return returns306({ entries, shops: [entries[0].shop], snapshot: null, goal: null })
}

const lines = run(entry('Б', { ...b, refunds: -1000 }, { ...a, refunds: -990 }), entry('А'))
if (lines.some(l => l.group !== 'Разбор' || l.store !== shop.id || !l.sku || !l.action)) throw Error('Область')
if (lines[0].sku !== 'А' || lines[0].status !== 'check' || lines[0].amount !== 350n) throw Error('Приоритет по росту')
const find = (prefix: string) => lines.find(l => l.sku === 'А' && l.title.startsWith(prefix))
if (find('Динамика')?.amount !== 350n) throw Error('Знак изменения')
const late = find('Возвраты по прошлым'), recent = find('Возвраты по текущим')
if (!late?.detail.includes('3 шт.') || late.amount !== null) throw Error('Прошлые продажи')
if (!recent?.detail.includes('1 шт.') || recent.amount !== null) throw Error('Текущие продажи')
const share = find('Доля')
if (!share?.detail.includes('20,00%') || !share.detail.includes('16,67%')) throw Error('Поздние возвраты попали в долю')
const decline = run(entry('В', { ...b, refunds: 80 }))
if (decline[0].amount !== -20n || decline.some(l => l.status === 'check')) throw Error('Снижение суммы')
const noSales = run(entry('Г', { ...b, qty: 0, current: 0 }))
if (!noSales.some(l => l.status === 'hold' && l.title.includes('Доли'))) throw Error('Нет знаменателя')
const short = { ...shop, periods: [shop.periods[0], '2026-01-08/2026-01-10'] }
if (!run(entry('Д', b, a, short)).some(l => l.status === 'hold')) throw Error('Разные периоды')
if (!run(entry('Е', { ...b, previous: 9 })).some(l => l.status === 'hold')) throw Error('Повтор возврата')
const direct = entry('Ж')
direct.row.item.direct = true
if (run(direct).some(l => l.status !== 'hold' || l.amount !== null)) throw Error('Начисления без сверки')
