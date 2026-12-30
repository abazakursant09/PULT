import { board250, csv250 } from './board250'
import { digest } from './home236'
import type { PulseShop } from './types'
import type { Insight } from './types250'

type Source = Pick<Insight, 'title' | 'detail' | 'action' | 'status'> & {
  sku: string
  amount: number | null
}
type Shop = PulseShop & { source350?: Source[] }

function shop(id: string, market: string, label: string, source350?: Source[]): Shop {
  return {
    id, market, label, source350, count: 2, revision: 'synthetic',
    periods: ['2026-02-01/2026-02-07', '2026-02-08/2026-02-14'],
    lines: [], suggestions: {},
  }
}

function journey(shops: Shop[]) {
  // Не подменяем строки источника расчётами по SKU или ручными ценами.
  const summary = digest(shops, {}, null)
  const { lines } = board250(summary, {}, null, null)
  return {
    rows: lines.filter(line => line.group === 'Разбор' && line.title.startsWith('Из отчёта · ')),
    csv: csv250(lines),
  }
}

const base: Source = {
  sku: '001', title: 'Сверка 376', detail: 'Акт № 7, строка 4',
  action: 'Сверьте начисление', status: 'fact', amount: 12005,
}
const shops = [
  shop('wb-1', 'wildberries', 'Север', [base, { ...base }]),
  shop('oz-1', 'ozon', 'Север', [{ ...base, amount: -2799, status: 'check' }]),
  shop('ym-1', 'yandex', 'Север', [{ ...base, amount: 0 }]),
]
const all = journey(shops)
if (all.rows.length !== 3) throw Error('Повтор внутри магазина или объединение разных площадок.')
for (const [market, amount, formatted, level] of [
  ['WB', 12005n, '120,05', 'По отчётам'],
  ['Ozon', -2799n, '-27,99', 'Проверить'],
  ['Яндекс Маркет', 0n, '0,00', 'По отчётам'],
] as const) {
  const store = market + ' · Север'
  const row = all.rows.find(r => r.store === store)
  if (!row || row.sku !== '001' || row.title !== 'Из отчёта · Сверка 376' ||
      row.amount !== amount || row.detail !== base.detail || row.action !== base.action ||
      row.status !== (level === 'Проверить' ? 'check' : 'fact')) {
    throw Error('Неверная привязка строки к магазину: ' + store)
  }
  const expected = '"Разбор";"' + store + '";"001";"' + level +
    '";"Из отчёта · Сверка 376";' + formatted + ';"Акт № 7, строка 4";"Сверьте начисление"'
  if (all.csv.split('\r\n').filter(line => line === expected).length !== 1) {
    throw Error('Проверьте сумму, статус и магазин в CSV: ' + store)
  }
}

const special: Source = {
  sku: '=1+1', title: 'Тара; "А"', detail: '  @Акт "Тест";\nстрока 8',
  action: '+Сверить "А"; затем Б', status: 'hold', amount: null,
}
const extra = shop('oz-2', 'ozon', 'Юг; "Б"', [special])
const mixed = journey([extra, shops[1]])
const held = mixed.rows.find(r => r.store === 'Ozon · Юг; "Б"')
if (mixed.rows.length !== 2 || !held || held.status !== 'hold' || held.amount !== null ||
    held.sku !== special.sku || held.detail !== special.detail || held.action !== special.action) {
  throw Error('Смешаны магазины одной площадки или изменён исходный текст.')
}
const escaped = '"Разбор";"Ozon · Юг; ""Б""";"\'=1+1";"Нужны данные";"Из отчёта · Тара; ""А""";;' +
  '"\'  @Акт ""Тест"";\nстрока 8";"\'+Сверить ""А""; затем Б"'
if (!mixed.csv.includes(escaped)) throw Error('Проверьте кавычки, формулы, перенос строки и пустую сумму CSV.')

const invalid: Source[] = [
  { ...base, detail: '' }, { ...base, title: '' }, { ...base, action: '' },
  { ...base, status: 'hold', amount: 0 }, { ...base, status: 'model' },
  { ...base, amount: 0.5 }, { ...base, amount: Number.MAX_SAFE_INTEGER + 1 },
  { ...base, amount: NaN },
]
const rejected = invalid.map((record, i) => ({ ...record, sku: 'REJECT-376-' + i }))
const without = journey([
  shop('wb-2', 'wildberries', 'Запад'),
  shop('oz-3', 'ozon', 'Восток', []),
  shop('ym-2', 'yandex', 'Центр', rejected),
])
if (without.rows.length || without.csv.includes('REJECT-376-')) {
  throw Error('Без основания, действия или корректной суммы вывод не должен попасть на доску или в CSV.')
}
const duplicate = journey([shops[0], { ...shops[0], label: 'Другой кабинет' }])
if (duplicate.rows.length || duplicate.csv.includes('Сверка 376')) {
  throw Error('Неоднозначный идентификатор магазина не должен давать вывод из отчёта.')
}
