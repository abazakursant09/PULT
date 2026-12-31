import { income } from './income234'

const stores = [
  { market: 'wildberries', store: '007' }, { market: 'ozon', store: '007' },
  { market: 'yandex', store: '09' }, { market: 'wildberries', store: '08' },
]
const header = ['Площадка', 'ID магазина', 'ID выплаты', 'Дата выплаты', 'К перечислению', 'Статус']
const wb = ['WB', '007', 'A-01', '29.02.2024', '12,05', 'Подтверждено']
const ozon = ['Ozon', '007', 'A-01', '2024-03-01', '0.01', 'Подтверждено']
const ym = ['Яндекс Маркет', '09', 'A-01', '2024-03-02', '10', 'Подтверждено']

function check(ok: boolean): void {
  if (!ok) throw new Error('Ошибка проверки выплат.')
}

function rejects(rows: string[][], allowed = stores): void {
  try {
    income(rows, allowed)
  } catch (error) {
    if (error instanceof Error && /[А-Яа-яЁё]/.test(error.message)) return
    throw error
  }
  throw new Error('Ожидался отказ в загрузке выплат.')
}

const events = income([header, wb, ozon, ym, ['WB', '08', ...wb.slice(2)]], stores)
check(events.length === 4 && events.every(event => event.kind === 'receipt'))
check(new Set(events.map(event => event.id)).size === 4)
check(events[0].date === '2024-02-29' && events[0].amount === 1205)
check(events[1].date === '2024-03-01' && events[1].amount === 1 && events[2].amount === 1000)
check(['WB', '007', 'строка 2'].every(part => events[0].label.includes(part)))
const canonical = ['wildberries', ...wb.slice(1)]
check(income([header, ym, canonical], stores)[1].id === events[0].id)
rejects([header, wb, canonical])
rejects([header, wb], [...stores, stores[0]])
rejects([header])
rejects([[...header, 'Примечание'], wb])
rejects([header, wb, []])
rejects([header, wb.slice(1)])
for (const [column, values] of [
  [0, ['Другой', 'Яндекс Маркет']], [1, ['7', '09', '007 ']], [2, ['', 'A,B', 'A;B']],
  [3, ['29.02.2023', '2024-04-31', '01/02/2024', '2024-2-01', '0000-01-01']],
  [4, ['0', '-1', '1.001', '1e3', '90071992547409.92']],
  [5, ['Ожидается', 'Подтверждено ', 'Отменено']],
] as const) {
  for (const value of values) {
    const row = wb.slice()
    row[column] = value
    rejects([header, ozon, row])
  }
}
