import { board250, csv250 } from './board250'
import { digest } from './home236'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function fixture(market: string, sku: string, delivery: number, revision = 'a') {
  const prior = { qty: 10, sales: 100000, fee: 10000, delivery: 7000, ads: 3000,
    other: 0, refunds: 0, previous: 0, current: 0 }
  const item: ProfitSku = { sku, unit: 'шт', net: false, pair: [prior, { ...prior, delivery, ads: 6000 }] }
  const shop: PulseShop = {
    id: 'store-' + market, market, label: 'Тест-' + market, revision, count: 2,
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'],
    lines: [], suggestions: {}, profitBasis: [item],
  }
  const row: Row236 = { item, ready: true, cost: 5000n, before: 30000n, after: 34000n - BigInt(delivery) }
  return { shop, row }
}

const wb = fixture('wildberries', 'COMMON-371', 12000)
const old = fixture('ozon', 'REMOVED-371', 16347)
const ym = fixture('yandex', 'COMMON-371', 14000)
const replacement = fixture('ozon', 'NEW-371', 11211, 'b')

function run(middle: typeof old, stale: Row236[] = []) {
  const shops = [wb.shop, middle.shop, ym.shop]
  const values = { [wb.shop.id]: [wb.row], [middle.shop.id]: [...stale, middle.row], [ym.shop.id]: [ym.row] }
  const summary = digest(shops, values, null)
  const { entries, lines } = board250(summary, values, null, null)
  const review = lines.filter(line => line.group === 'Разбор')
  const csv = csv250(lines)
  return { entries, lines, review, csv }
}

const encode = (value: unknown) => JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v)
const first = run(old)
const original = encode(first)
const repeat = run(old)
check(original === encode(repeat), 'Повторный расчёт изменил разбор или CSV')
check(first.entries.length === 3 && new Set(first.entries.map(e => e.shop.id)).size === 3,
  'Нужны три разных магазина без дублей')
check(first.review.some(r => r.sku === 'REMOVED-371' && r.amount === -12347n) &&
  first.csv.includes('"REMOVED-371"') && first.csv.includes(';-123,47;') && first.csv.includes('176,53'),
  'До замены в разборе и CSV должны присутствовать старые SKU, изменение и вклад')

// Retain the obsolete row in values: the current report must determine membership.
const changed = run(replacement, [old.row])
check(changed.entries.length === 3 && changed.entries.every(e => e.row.item.sku !== 'REMOVED-371') &&
  changed.entries.some(e => e.shop.id === old.shop.id && e.row.item.sku === 'NEW-371' && e.row.after === 22789n),
  'Замена отчёта должна заменить товар, а не добавить четвёртый')
check(changed.review.some(r => r.sku === 'NEW-371' && r.amount === -7211n) &&
  changed.csv.includes('"NEW-371"') && changed.csv.includes(';-72,11;') && changed.csv.includes('227,89'),
  'Новые суммы должны пройти через разбор и экспорт')
check(!changed.review.some(r => r.amount === -12347n || r.amount === 17653n || r.amount === 16347n),
  'Старые числовые суммы остались в разборе')
for (const marker of ['REMOVED-371', '123,47', '176,53', '163,47']) {
  check(!encode(changed.review).includes(marker) && !changed.csv.includes(marker),
    'В тексте разбора или CSV остались данные старого отчёта: ' + marker)
}
check(encode(changed) === encode(run(replacement)), 'Старая строка влияет на результат после замены')
check(encode(first) === original, 'Пересчёт изменил предыдущий результат')

for (const [source, label, delta] of [
  [wb, 'WB · Тест-wildberries', -8000n],
  [ym, 'Яндекс Маркет · Тест-yandex', -10000n],
] as const) {
  const before = first.review.filter(r => r.store === label)
  const after = changed.review.filter(r => r.store === label)
  check(before.some(r => r.sku === 'COMMON-371' && r.amount === delta) && encode(before) === encode(after),
    'Изменился разбор другого магазина: ' + label)
  const slice = (csv: string) => csv.split('\r\n').filter(line => line.includes(';"' + label + '";'))
  const exported = slice(first.csv)
  check(exported.length > 0 && encode(exported) === encode(slice(changed.csv)),
    'Изменились строки экспорта другого магазина: ' + label)
  check(encode(first.entries.filter(e => e.shop.id === source.shop.id)) ===
    encode(changed.entries.filter(e => e.shop.id === source.shop.id)), 'Изменился товар другого магазина')
}
