import { needs61 } from './needs61'
import type { PulseShop } from './types'

const a = '2026-01-01/2026-01-07', b = '2026-01-08/2026-01-14'
function shop(market: string, forms: Record<string, string[]>, id = market) {
  const base: PulseShop = { id, market, label: 'Магазин', revision: '1', count: 2,
    periods: [a, b], lines: [], suggestions: {} }
  return { ...base, forms }
}
const detail = 'Детализация еженедельного отчёта о реализации'
const weekly = 'Еженедельный отчёт о реализации'
if (needs61([shop('wildberries',{[a]:['Сводка WB','Детализация WB']})]).length) throw Error('Сводка принята')
const generic = needs61([shop('ozon',{[a]:['Реализация Ozon','Начисления Ozon']})])
if (generic.length!==1 || !generic[0].document.includes('Уточните')) throw Error('Неизвестный вид реализации')
const wb = shop('wildberries', { [a]: [detail, detail], [b]: [weekly] }, 'магазин-1')
const ozon = shop('ozon', {
  [a]: ['Отчет о начислениях', 'Позаказный отчёт о реализации товаров'],
  [b]: ['Отчёт о реализации товаров + Позаказный отчёт о реализации товаров'],
})
const ym = shop('yandex', { [a]: ['О платежах'], [b]: ['Акт об оказании услуг'] })
const result = needs61([wb, wb, ozon, ym])
if (result.length !== 6 || result.some(r => !r.reason.trim())) throw Error('Нужна одна причина на каждый пробел')
for (const [store, period, document] of [
  [wb.id, a, weekly], [wb.id, b, 'Детализация отчёта о реализации'],
  [ozon.id, a, 'Отчёт о реализации товаров'], [ozon.id, b, 'Отчёт о начислениях'],
  [ym.id, a, 'Акт об оказании услуг'], [ym.id, b, 'О платежах'],
]) {
  if (!result.some(r => r.store === store && r.period === period && r.document === document))
    throw Error('Неверный документ или период: ' + document)
}

const full = shop('wildberries', { [a]: [weekly], [b]: [detail] }, wb.id)
if (needs61([wb, full]).length) throw Error('Не запрашивать принятый файл повторно')
const fields = { ...shop('yandex', { [b]: ['  О   ПЛАТЕЖАХ + Акт оказанных услуг  '] }),
  partial: { period: b, rows: [{ sku: '001', realization: '', realizationLabel: '', missing: ['SKU', 'Себестоимость'] }] } }
if (needs61([fields]).length) throw Error('Пробел поля не означает отсутствие документа')
if (needs61([shop('ozon', {}), shop('unknown', { [a]: [] })]).length) throw Error('Нет подтверждённого перечня')
const empty = shop('yandex', { [a]: [] })
const separate = needs61([empty, { ...empty, id: 'другой' }])
if (separate.length !== 4 || separate.some(r => /себестоим|прайс/i.test(r.document)))
  throw Error('Магазины независимы, закупочные цены добровольны')
