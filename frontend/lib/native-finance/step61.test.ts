import { step61 } from './step61'
import type { PulseLine, PulseShop } from './types'

function line(key: string, before: number, after: number): PulseLine {
  return { key, before, after, title: 'Клики', ref: 'Строка 8', times: 1, points: [], basis: [] }
}
const delivery = line('delivery', 100, 151)
const ads = line('ads:click', 200, 99)
const net = line('ads:net', 300, 300)
const shop: PulseShop = { id: '1', label: 'Тест', market: 'ozon', revision: '1', count: 2,
  periods: ['2026-01-01/2026-01-07', '2026-01-08/2026-01-14'], lines: [delivery, ads, net], suggestions: {} }

for (const [market, label] of [['wildberries', 'WB'], ['ozon', 'Ozon'], ['yandex', 'Яндекс Маркета']]) {
  const source = { ...shop, market }
  const route = step61(source, 'delivery')
  const clicks = step61(source, 'ads:click')
  const total = step61(source, 'ads:net')
  if (!route.action.includes('рост на 0,51 ₽') || !route.criterion.includes('1,51 ₽')) throw Error('Доставка')
  if (!clicks.action.includes('снижение на 1,01 ₽') || !clicks.criterion.includes('0,99 ₽')) throw Error('Статья')
  if (!total.action.includes('не изменилась') || !total.criterion.includes('3,00 ₽')) throw Error('Итог')
  for (const step of [route, clicks, total]) {
    if (!step.action.includes(label) || !step.action.includes('Строка 8') ||
        !step.criterion.includes('0,00 ₽') || /экономи/i.test(step.action)) throw Error('Основание и критерий')
  }
}
for (const lines of [[net], [ads, ads], [{ ...ads, ref: '' }], [{ ...ads, before: NaN }]]) {
  const step = step61({ ...shop, lines }, 'ads:click')
  if (/рост на|снижение|не изменилась/.test(step.action) || !step.criterion.includes('ads:click')) {
    throw Error('Нельзя подставлять итог, дубль или неизвестную сумму.')
  }
}
if (!step61({ ...shop, lines: [line('delivery', 0, 0)] }, 'delivery').action.includes('не изменилась')) {
  throw Error('Подтверждённый ноль не равен отсутствию данных.')
}
