import { cause61 } from './cause61'
import type { PulseShop } from './types'

function sample(market: string): PulseShop {
  const a = { qty: 2, sales: 1000, refunds: 0, fee: 0, ads: 100, delivery: 300,
    current: 0, previous: 0, other: 0 }
  return { id: 'S', label: 'Тест', market, count: 2, revision: '1', lines: [], suggestions: {},
    periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'],
    profitBasis: [{ sku: '001', unit: 'шт', net: false,
      pair: [a, { ...a, qty: 3, ads: 180, delivery: 420 }] }] }
}

for (const market of ['wildberries', 'ozon', 'yandex']) {
  const shop = sample(market)
  const delivery = cause61(shop, 'delivery')
  if (!delivery.includes('SKU 001') || !delivery.includes('+1,50') || !delivery.includes('−0,30') ||
      !delivery.includes('не весь магазин')) throw Error('Разложение доставки по SKU')
  const ads = cause61(shop, 'ads:net')
  if (!ads.includes('+0,50') || !ads.includes('+0,30') || !ads.includes('Нельзя установить')) {
    throw Error('Выкуп не равен клику')
  }
  shop.lines.push({ key: 'ads:test', title: 'Тест', before: 100, after: 180, times: 2,
    basis: ['sku', '001'], ref: 'Строка 1', points: [] })
  if (!cause61(shop, 'ads:test').includes('SKU 001')) throw Error('Связь рекламы')
  shop.lines[0].basis[1] = '1'
  if (cause61(shop, 'ads:test').includes('001')) throw Error('Чужой SKU')
  shop.profitBasis = null
  if (!cause61(shop, 'delivery').includes('Нельзя установить')) throw Error('Недостаточно данных')
}

const card = { status: 'fact', sku: '002', title: 'Прямые расходы Ozon',
  detail: 'Логистика 2,00 ₽ → 6,00 ₽: изменение 4,00 ₽. Число списаний 2 → 3: эффект 1,00 ₽ по прежней средней. Средняя стоимость 1,00 ₽ → 2,00 ₽: эффект 3,00 ₽.' }
const ozon = { ...sample('ozon'), profitBasis: null, source350: [card, card] }
const answer = cause61(ozon, 'delivery')
if (!answer.includes('SKU 002') || answer.split('Число списаний').length !== 2) throw Error('Повтор списаний')
ozon.source350.push({ ...card, detail: card.detail.replace('2 → 3', '2 → 4') })
if (!cause61(ozon, 'delivery').includes('Нельзя установить')) throw Error('Конфликт разбивки')

for (const detail of ['Доставка: прямая 2,00 ₽, обратная 1,00 ₽.',
  'Прямая доставка: 2,00 ₽. Обратная доставка: 1,00 ₽.']) {
  const shop = { ...sample('yandex'), source350: [{ ...card, title: 'Доставка', detail }] }
  const text = cause61(shop, 'delivery')
  if (!text.includes('2,00 ₽') || !text.includes('состав расходов')) throw Error('Направления не доказывают рост')
}
