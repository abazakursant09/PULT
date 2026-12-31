import { date78, timing78 } from './date78'
import type { Item78, Offer78, Pick78 } from './plan78'

const offer: Offer78 = { supplier: 'А', cost: 100, capacity: 50, production: 2, transit: 3,
  acceptance: 1, delay: 2, refs: ['Условия'] }
const item: Item78 = { sku: '001', asOf: '2024-02-25', sales: 7, days: 10, stock: 8, incoming: 2,
  safety: 3, net: 200, target: 50, offers: [offer], refs: ['Остатки'] }
const dates = timing78(item, offer)
if (dates.order !== '2024-02-27' || dates.arrival !== '2024-03-06' || dates.late !== 0)
  throw Error('Заказ за 8 дней до границы резерва, включая 29 февраля')
const pick: Pick78 = { sku: '001', supplier: 'А', qty: 5, cost: 500, profit: 500,
  order: dates.order, arrival: dates.arrival, refs: ['Условия', 'План'] }
const [plan] = date78([item], 500, [pick], 'shop')
if (plan.store !== 'shop' || plan.sku !== item.sku || plan.status !== 'model' ||
    !['2024-02-29', '2024-03-03', '2024-03-04', '2024-03-06',
      ' Источник: Остатки; Условия; План'].every(text => plan.detail.includes(text)))
  throw Error('Этапы поставки и источники')
const short = { ...item, stock: 6 }
const late = timing78(short, offer)
if (late.order !== item.asOf || late.arrival !== '2024-03-04' || late.late !== 1 ||
    !date78([short], 500, [pick], 'shop')[0].detail.includes('резерва: 1 дн.'))
  throw Error('Запас на 7 полных дней, задним числом не заказывать')
if (timing78({ ...item, stock: 0 }, offer).late !== 8) throw Error('Резерв уже затронут')
if (date78([{ ...item, sales: 0 }], 500, [pick], 'shop').length ||
    date78([item], 500, [], 'shop').length) throw Error('Нет спроса или выбранных закупок')
const max = Number.MAX_SAFE_INTEGER
if (timing78({ ...item, stock: max, incoming: 2, safety: max, days: max, sales: max }, offer).late !== 6)
  throw Error('Точность расчёта запаса')
