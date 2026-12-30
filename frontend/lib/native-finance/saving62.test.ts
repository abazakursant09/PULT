import { saving62 } from './saving62'
import type { Entry } from './types250'

function sample(id = 'A'): Entry {
  const a = { qty: 2, sales: 1000, ads: 100, delivery: 101, fee: 0, refunds: 0, other: 0, previous: 0, current: 0 }
  const b = { ...a, qty: 3, sales: 1500, delivery: 200, ads: 180 }
  return {
    shop: { id, market: 'ozon', label: 'Тест', periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
      count: 2, revision: '1', lines: [], suggestions: {} },
    row: { ready: true, item: { sku: '001', unit: 'шт', net: false, pair: [a, b] },
      before: 599n, after: 820n, cost: 100n },
    points: [], outcomes: [{ period: '2026-01-08/2026-01-14', kind: 'ads', expected: 30n, actual: 221n }],
  }
}

function run(...entries: Entry[]) {
  return saving62({ shops: entries.map(e => e.shop), entries, snapshot: null, goal: null })
}

const a = sample()
const lines = run(a, sample('B'))
// Доставка: 200 − округлённые 151,5. Реклама: 180 − 150. Историю не прибавляем.
if (lines.length !== 2 || lines.some(r => r.amount !== 78n || r.status !== 'model' ||
    r.group !== 'Разбор' || r.sku !== '001') || lines[1].store !== 'B') throw Error('Область или сумма')
if (run(a, a).length !== 1 || run(a, a)[0].amount !== null) throw Error('Повтор SKU')
const [old, now] = a.row.item.pair
now.ads = 120
if (run(a)[0].amount !== 48n) throw Error('Уже сниженный расход не требует повышения')
now.delivery = 150
if (run(a)[0].amount !== 0n) throw Error('Рост объёма не означает перерасход')
old.delivery = 0
now.ads = 180
if (run(a)[0].amount !== 30n || !run(a)[0].detail.includes('Не учтено')) throw Error('Частичная база')
old.ads = 0
if (run(a)[0].amount !== null) throw Error('Нельзя предполагать бесплатную услугу')
for (const change of [{ qty: 0 }, { refunds: -1 }, { current: 1 }, { previous: 1 }, { qty: 1.5 }]) {
  const e = sample()
  Object.assign(e.row.item.pair[0], change)
  const [r] = run(e)
  if (r.status !== 'hold' || r.amount !== null) throw Error('Несопоставимые периоды')
}
