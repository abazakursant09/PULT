import { economics451 } from './economics451'
import { coverage456 } from './coverage456'
import { charges461 } from './charges461'
import { claim466 } from './claim466'
import { owner470 } from './owner470'
import type { ProfitSku, PulseShop } from './types'
import type { Context, Entry, Insight } from './types250'

// Independent fixtures. Report all violated invariants in a single run.
const failures: string[] = []
function expect(ok: boolean, message: string) {
  if (!ok) failures.push(message)
}

function sample(id = 'shop-A', market = 'ozon'): Entry {
  const p = { qty: 2, sales: 10000, refunds: 0, fee: 1000, delivery: 300,
    ads: 200, other: 100, previous: 0, current: 0 }
  const item: ProfitSku = { sku: '001', unit: 'шт', net: false, pair: [p, { ...p }] }
  const shop: PulseShop = {
    market, id, label: id, revision: 'synthetic', count: 2, costScope: 'test',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'],
    lines: [], suggestions: {}, profitBasis: [item],
  }
  return { shop, row: { item, ready: true, cost: 4000n, before: 400n, after: 400n },
    points: [], outcomes: [] }
}

function context(entries: Entry[], shops = entries.map(e => e.shop)): Context {
  return { entries, shops, goal: null, snapshot: null }
}

const monetary = (i: Insight) => i.amount !== null
const draft = (i: Insight) => i.title.startsWith('Черновики') && i.status === 'check'
const a = sample()
const b = sample('shop-B')
const valid = owner470(context([a, b])).filter(monetary)
expect(valid.length === 2 && new Set(valid.map(i => i.store)).size === 2 &&
  valid.every(i => i.amount === 400n && i.status === 'fact'), 'Контроль: вклад по двум магазинам с одинаковым SKU')

// 491. Удержание комиссии второй раз и несовпадение на копейку.
const net = sample()
net.row.item.net = true
expect(!economics451(context([net])).some(monetary), '451: повторно вычтена комиссия')
const mismatch = sample()
mismatch.row.after += 1n
const inconsistent = context([mismatch])
expect(!economics451(inconsistent).some(monetary), '451: сумма при расхождении на копейку')
expect(!coverage456(inconsistent).some(i => i.status === 'fact'),
  '456: вклад объявлен сверенным при расхождении на копейку')

// 492. Магазин не выбран, либо строка принадлежит другой области затрат.
const outside = context([a, b], [a.shop])
expect(!owner470(outside).some(i => i.store === b.shop.id),
  '470: результат чужого магазина вне списка ctx.shops')
const substituted = { ...a, shop: { ...a.shop, costScope: 'другой владелец' } }
const foreign = context([substituted], [a.shop])
expect(!economics451(foreign).some(monetary), '451: сумма из другой области затрат')
expect(!coverage456(foreign).some(i => i.status === 'fact'), '456: чужая строка признана сверенной')

// 493. Повтор строки, общий ID на разных площадках, неполная детализация.
const twice = context([a, a], [a.shop])
expect(!owner470(twice).some(monetary), '470: повтор одной строки дал сумму')
const collision = context([a, sample(a.shop.id, 'yandex')])
expect(!owner470(collision).some(monetary), '470: денежные выводы с неоднозначным store')
const partial = sample()
partial.shop.partial = { period: partial.shop.periods[1], rows: [{
  sku: '001', realization: '100,00 ₽', realizationLabel: 'Продажи', missing: ['Комиссия'],
}] }
expect(!owner470(context([partial])).some(monetary), '470: неполный SKU дал сумму')

// 494. Номер строки — часть адреса, а не доказательство повторного списания.
function charge(line: number) {
  return { sku: '001', title: 'Отдельная строка начислений Ozon', status: 'check' as const,
    amount: -12005, detail: '2026-02, строка ' + line + ': Логистика · −120,05 ₽.', action: 'Сверить' }
}
function ledger(id: string, ...source350: ReturnType<typeof charge>[]): PulseShop {
  const shop = { ...sample(id).shop, profitBasis: null, source350 }
  return shop
}
const first = charge(4), second = charge(5)
const isolated = context([], [ledger('A', first, { ...first }), ledger('B', second)])
expect(!charges461(isolated).some(i => i.referenceCents != null),
  '461: повтор источника или совпадение между магазинами принято за две операции')
const pair = context([], [ledger('A', first, second, { ...first })])
const checks = charges461(pair)
expect(checks.length === 1 && checks[0].referenceCents === 12005n && checks[0].amount === null,
  '461: нужна одна справочная сумма без начисления убытка')
const output = owner470(pair)
expect(!output.some(monetary) && output.filter(draft).length === 1 &&
  output.some(i => draft(i) && i.detail.includes('120,05 ₽') && i.detail.includes('строка 4') &&
    i.detail.includes('строка 5')), '470: черновик потерял источник или задвоил деньги')

// 495. Повреждённый дубль не должен исчезать до проверки конфликта адресов.
const conflict = context([], [ledger('A', first, second, { ...first, sku: '002' })])
expect(!owner470(conflict).some(draft), '461: конфликт SKU по одному адресу не остановил черновик')
const corrupt = context([], [ledger('A', first, second, { ...first, amount: -999 })])
expect(!owner470(corrupt).some(draft),
  '461: несовпадение текста и суммы в дубле строки 4 скрыто до проверки адреса')
const request: Insight = { store: 'A', sku: '001', title: 'Сверка', status: 'check',
  detail: 'Источник: отсутствует.', action: 'Проверить', amount: 12005n }
expect(!claim466([request]).some(i => i.status === 'check'),
  '466: отсутствие источника принято за ссылку')
expect(!claim466([{ ...request, detail: first.detail }, { ...request, detail: first.detail, amount: null }])
  .some(i => i.status === 'check'), '466: неполный дубль не остановил запрос')

if (failures.length) throw new Error('Аудит 491–495:\n' + failures.join('\n'))
