import { charges461 } from './charges461'
import { owner470 } from './owner470'
import type { PulseShop } from './types'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

function ozon(line: number) {
  return { sku: '001', title: 'Отдельная строка начислений Ozon', status: 'fact',
    detail: `2026-02, строка ${line}: Доставка · −12,34 ₽.`, amount: -1234, action: 'Сверьте отчёт.' }
}
type Record350 = Omit<ReturnType<typeof ozon>, 'amount'> & { amount: number | null }
function shop(market: string, source350: Record350[], id = market) {
  return { market, id, label: 'Тест', revision: '1', count: 1, lines: [], suggestions: {},
    periods: ['2026-01', '2026-02'], source350 }
}
function run(...shops: PulseShop[]) {
  return charges461({ shops, entries: [], snapshot: null, goal: null })
}

const a = ozon(3), b = ozon(107)
const repeated = run(shop('ozon', [a, a, b]))
const drafts=owner470({shops:[shop('ozon',[a,a,b])],entries:[],snapshot:null,goal:null})
  .filter(l=>l.title.startsWith('Черновики · '))
check(drafts.length===1&&drafts[0].status==='check'&&drafts[0].amount===null&&
  drafts[0].detail.includes('12,34')&&drafts[0].detail.includes('строка 107'),'Сумма строки не долг')
check(repeated.length === 1 && repeated[0].sku === '001' && repeated[0].store === 'ozon' &&
  repeated[0].detail === a.detail + ' ' + b.detail, 'Точные ссылки на разные строки без дублирования')
check(!run(shop('ozon', [a, a])).length, 'Копия строки не является отдельной операцией')
check(!run(shop('ozon', [a]), shop('ozon', [b], 'другой')).length, 'Не смешивать магазины')
for (const other of [
  { ...b, sku: '1' }, { ...b, detail: b.detail.replace('02,', '03,') },
  { ...b, detail: b.detail.replace('Доставка', 'Комиссия') },
  { ...b, amount: -1235 }, { ...b, status: 'hold', amount: null },
  { ...b, detail: b.detail.replace('12,34', '12,35'), amount: -1235 },
]) check(!run(shop('ozon', [a, other])).length, 'Неодинаковые основания или суммы')
const conflict = run(shop('ozon', [a, { ...a, sku: '002' }]))
check(conflict.length === 1 && !conflict[0].sku && conflict[0].detail.includes('002'),
  'Конфликт адреса не приписывается одному товару')

const wb = { ...a, title: 'WB · Разница по SKU', amount: 99001,
  detail: '2026-02. Удержания: 2,01 ₽. Разница после указанных расходов: 990,01 ₽. Источники: файл 1, лист 2, строка 47' }
const ym = { ...a, title: 'Неполная сверка услуг ЯМ', status: 'check', amount: null,
  detail: '2026-02 · Платежи, строка 8. Доставка: прямая 2,00 ₽, обратная 0,00 ₽. Акт, строка 20.' }
const cards = run(shop('wildberries', [wb]), shop('yandex', [ym]))
check(cards.length === 2 && cards[0].detail === wb.detail && cards[1].detail === ym.detail,
  'Основания и ссылки на документы сохранены без изменений')
check([...cards, ...repeated, ...conflict].every(r => r.group === 'Разбор' && r.status === 'check' &&
  r.amount === null && !/долг/i.test(r.title + r.action)), 'Сигнал не создаёт денежного требования')
for (const value of ['0,00', '−2,01']) {
  check(!run(shop('wildberries', [{ ...wb, detail: wb.detail.replace('2,01', value) }])).length,
    'Нулевые удержания и сторно исключены')
}
check(!run(shop('wildberries', [{ ...wb, detail: 'Удержания: 2,01 ₽.' }])).length, 'Нет ссылки')
check(!run(shop('yandex', [{ ...ym, title: 'Остаток по связанным операциям ЯМ', status: 'fact' }])).length,
  'Итог по операциям не является отдельным удержанием')
