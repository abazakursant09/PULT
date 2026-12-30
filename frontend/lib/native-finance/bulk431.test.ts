import { board250, csv250 } from './board250'
import { digest } from './home236'
import { filter366 } from './filter366'
import type { ProfitSku, PulseShop } from './types'
import type { Row236 } from './types236'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const labels = ['WB · Маяк', 'Ozon · Маяк', 'Яндекс Маркет · Маяк']
const markets = ['wildberries', 'ozon', 'yandex']
const marker = 'Сверка-431'
const tail = 'Ёлка-1000'
const oldAmount = -987654321
const newAmount = 876543219
const p = { qty: 10, sales: 100000, fee: 10000, delivery: 7000, ads: 3000,
  other: 0, refunds: 0, previous: 0, current: 0 }

function fixture(market: string, index: number, replace = false) {
  const item: ProfitSku = { sku: 'Основа', unit: 'шт', net: false,
    pair: [p, { ...p, delivery: 12000, ads: 6000 }] }
  const shop: PulseShop = { id: market, market, label: 'Маяк', revision: replace ? 'b' : 'a',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'], count: 2,
    lines: [], suggestions: {}, profitBasis: [item] }
  const source350 = Array.from({ length: 1000 }, (_, i) => ({
    sku: replace && i === 999 ? 'Замена-431' : 'Ёлка-' + String(i + 1).padStart(4, '0'),
    title: marker, detail: 'Строка ' + (i + 1), action: 'Сверьте акт', status: 'fact' as const,
    amount: index === 1 && i === 999 ? (replace ? newAmount : oldAmount) : index * 10000 + i,
  }))
  return { ...shop, source350 }
}

const shops = markets.map((market, index) => fixture(market, index))
const changed = [shops[0], fixture('ozon', 1, true), shops[2]]
const key = (store: string, sku: string) => JSON.stringify([store, sku])

function run(input: typeof shops) {
  const values: Record<string, Row236[]> = {}
  const expected = new Map<string, bigint>()
  input.forEach((shop, index) => {
    values[shop.id] = [{ item: shop.profitBasis![0], ready: true, before: 30000n, after: 22000n, cost: 5000n }]
    for (const r of shop.source350) expected.set(key(labels[index], r.sku), BigInt(r.amount))
  })
  check(expected.size === 3000, 'Нужны три тысячи разных пар магазин–SKU')
  const { entries, lines } = board250(digest(input, values, null), values, null, null)
  check(entries.length === 3, 'Все магазины должны пройти проверку исходных данных')
  const source = filter366(lines, marker)
  const pending = new Map(expected)
  for (const line of source) {
    const id = key(line.store!, line.sku!)
    check(line.group === 'Разбор' && line.status === 'fact' && line.amount === pending.get(id) &&
      pending.delete(id), 'Повтор, потеря копеек или чужой магазин: ' + id)
  }
  check(!pending.size && source.length === 3000, 'Разбор обрезал исходные строки')
  const csv = csv250(lines)
  const records = csv.split('\r\n').filter(line => line.includes(marker))
  check(records.length === 3000, 'CSV должен включать каждую исходную строку один раз')
  // The synthetic marker rows contain no embedded delimiters or quotes.
  for (const record of records) {
    const fields = record.split(';')
    const id = key(fields[1].slice(1, -1), fields[2].slice(1, -1))
    check(fields.length === 8 && /^-?\d+,\d{2}$/.test(fields[5]) &&
      BigInt(fields[5].replace(',', '')) === expected.get(id) && expected.delete(id),
    'CSV: повтор или расхождение суммы в копейках для ' + id)
  }
  check(!expected.size, 'Не все пары магазин–SKU дошли до CSV')
  return { lines, source, csv }
}

const first = run(shops)
const matches = filter366(first.lines, '«елКА-1000»')
check(matches.length === 3 && labels.every(label => matches.some(r => r.store === label && r.sku === tail)),
  'Точный поиск общего SKU должен найти хвост каждого магазина')
const cents = filter366(first.lines, '−9 876 543,21 ₽')
check(cents.length === 1 && cents[0].store === labels[1] && cents[0].sku === tail &&
  csv250(cents).split('\r\n').length === 2 && csv250(cents).includes(';-9876543,21;'),
  'Экспорт отфильтрованной отрицательной суммы без повторов')
check(filter366(first.source, labels[2]).length === 1000, 'Фильтр магазина')
check(run(shops).csv === first.csv, 'Повторная сборка изменила выгрузку')

const second = run(changed)
check(filter366(second.lines, '"Ёлка-1000"').length === 2 &&
  !filter366(second.lines, '-9876543.21').length && !second.csv.includes('-9876543,21'),
  'Старая строка Ozon осталась после замены')
const added = filter366(second.lines, '"Замена-431"')
check(added.length === 1 && added[0].store === labels[1] && added[0].amount === BigInt(newAmount),
  'Новая строка должна заменить только хвост Ozon')
for (const label of [labels[0], labels[2]]) {
  check(csv250(filter366(first.source, label)) === csv250(filter366(second.source, label)),
    'Замена затронула другой магазин: ' + label)
}
check(run(changed).csv === second.csv, 'Повтор после замены задвоил или изменил строки')
