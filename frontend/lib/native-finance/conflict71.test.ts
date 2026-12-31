import { conflict71 } from './conflict71'
import type { Insight } from './types250'

const loss: Insight = { store: 'A', sku: '01', title: 'Отрицательный вклад SKU',
  amount: -10n, status: 'fact', detail: 'Минус', action: 'Сверьте расходы.' }
const rank = { ...loss, title: '№1 по вкладу', amount: 100n, action: 'Развивать: проверить спрос.' }
const purchase = (store: string) => ({ ...rank, store, status: 'model' as const,
  title: 'Закупить 1 шт.', detail: 'На товар 1 ₽\nВесь план: 2 ₽. Источник: тест',
  action: 'Сверьте спрос.', pick: { store, sku: '01', units: 1, spend: 100n, gain: 20n,
    cost: 100n, period: '2026-04' } })
const a = purchase('A'), b = purchase('B')
const budget = { name: 'Бюджет закупки', rows: [a, b] }
const input = [budget, { name: 'Рейтинг товаров', rows: [rank] },
  { name: 'Убыточные товары', rows: [loss] }, { name: 'Пусто', rows: [] }]
const { sections, issues } = conflict71(input)
const [stop, ok] = sections[0].rows
if (sections.length !== input.length || sections.some((s, i) => s.name !== input[i].name) ||
    stop.status !== 'hold' || stop.amount !== null || 'pick' in stop || !issues.length)
  throw Error('Блокировка закупки без удаления разделов')
if (!('pick' in ok) || ok.pick !== b.pick || ok.detail.includes('Весь план') || !ok.detail.includes('Источник'))
  throw Error('Другой магазин: сохранить закупку, убрать устаревшую сумму')
if (sections[1].rows[0].action.startsWith('Развивать') || !rank.action.startsWith('Развивать') ||
    !b.detail.includes('Весь план') || !a.pick) throw Error('Изменён исходник или осталось развитие')

const gap: Insight = { title: 'Риск кассового разрыва', status: 'check', amount: -1n,
  detail: 'Не хватает денег', action: 'Отложить' }
for (const cash of [{ name: 'Деньги и резерв', rows: [gap] },
  { name: 'Запас денег', rows: [{ ...gap, status: 'hold' as const, amount: null,
    detail: 'Дефицит на горизонте 90 дней: 1 ₽.' }] }]) {
  const result = conflict71([budget, cash, { name: 'Рейтинг товаров', rows: [rank] }])
  if (result.sections[0].rows.some(r => 'pick' in r) ||
      result.sections[2].rows[0].action.startsWith('Развивать')) throw Error('Общий разрыв')
}
const separate = conflict71([budget, { name: 'План по товарам', rows: [loss] },
  { name: 'Повторные закупки', rows: [{ ...a, title: 'Реинвестирование за 30 дней' }] }])
if (!separate.sections[0].rows.every(r => 'pick' in r && r.action.includes('Не складывайте')) ||
    !separate.issues.some(r => r.status === 'check')) throw Error('Падение не убыток, планы не суммируются')
if (conflict71([]).issues.length) throw Error('Нет разделов')
