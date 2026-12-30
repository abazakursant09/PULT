import { range296 } from './range296'
import type { Entry } from './types250'

function sample(sku: string, before: bigint, after: bigint, id = '1'): Entry {
  const p = { sales: 10000, qty: 1, fee: 0, refunds: 0, delivery: 0, ads: 0, other: 0, previous: 0, current: 0 }
  return {
    shop: { id, market: 'ozon', label: 'Тест', revision: 'v', count: 2, lines: [], suggestions: {},
      periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'] },
    row: { item: { sku, unit: 'шт', pair: [p, p], net: false }, before, after, ready: true, cost: 100n },
    points: [], outcomes: [],
  }
}

function run(...entries: Entry[]) {
  const shops = [...new Map(entries.map(e => [e.shop.id, e.shop])).values()]
  return range296({ entries, shops, snapshot: null, goal: null })
}
function check(ok: boolean, message: string): void {
  if (!ok) throw new Error(message)
}

const a = sample('А', 100n, 750n)
const b = sample('Б', 500n, 250n)
const c = sample('В', 0n, -200n)
const rows = run(b, c, a, sample('А', 50n, 99n, '2'))
check(rows.every(r => r.group === 'Разбор' && !!r.action), 'Группа и действие')
const first = rows.filter(r => r.store === '1')
const ranked = first.filter(r => r.title.startsWith('Вклад в ассортимент'))
check(ranked.map(r => r.sku).join() === 'А,Б,В', 'Сортировка по вкладу, а не по продажам')
check(ranked[0].detail.includes('2 → 1') && ranked[1].detail.includes('1 → 2'), 'Смена места')
check(first.some(r => r.title.startsWith('Концентрация') && r.detail.includes('75,00%') &&
  r.amount === 750n), 'Убытки не уменьшают знаменатель')
check(first.some(r => r.title.startsWith('Влияние') && r.amount === -200n &&
  r.detail.includes('8,00')), 'Фактический итог после убытков')
const models = first.filter(r => r.status === 'model')
check(models.length === 1 && models[0].sku === 'В' && models[0].amount === 200n &&
  models[0].detail.includes('10,00') && c.row.after === -200n, 'Условный вывод одного товара')
check(rows.some(r => r.store === '2' && r.amount === 99n && r.detail.includes('100,00%')), 'Отдельный магазин')

const big = 10n ** 30n
const tied = run(sample('Б', 0n, big), sample('А', 0n, big), sample('В', 0n, 0n))
check(tied.filter(r => r.title.includes('место 1 из')).length === 2 &&
  tied.some(r => r.title.includes('место 3 из')), 'Равные вклады делят место')
check(tied.some(r => r.amount === big * 2n), 'Точный итог без преобразования в число')
const negative = run(sample('А', 0n, -20n), sample('Б', 0n, -10n))
check(negative.some(r => r.status === 'hold' && r.amount === null) &&
  negative.some(r => r.amount === -30n) && !negative.some(r => r.detail.includes('%')), 'Нет базы для долей')
check(run(a, a).every(r => r.status === 'hold'), 'Повтор SKU')
const stale = sample('Г', 10n, 20n)
stale.shop.periods[0] = stale.shop.periods[1]
check(run(stale).every(r => !r.detail.includes('Место')), 'Нет динамики при пересечении периодов')
check(run().length === 0, 'Пустой ассортимент')
