import { route486, routeTargets486 } from './route486'
import type { Insight } from './types250'

function check(ok: boolean, message: string) {
  if (!ok) throw new Error(message)
}

const scenario: Insight = { store: 'А', sku: '01', group: 'Разбор', status: 'model',
  title: 'Смена тарифа', detail: 'Модель на 10 выкупов.', action: 'Запросите тариф.', amount: 999999n }
const audit: Insight = { ...scenario, status: 'check', title: 'Расходы на доставку',
  detail: 'Акт 7, строка 42.', action: 'Сверьте габариты.', amount: -500n }
const missing: Insight = { ...audit, status: 'hold', sku: '02', title: 'Нет себестоимости',
  detail: 'Не указана цена партии 17.', action: 'Введите цену из накладной 17.', amount: null }
const fact: Insight = { ...scenario, status: 'fact', title: 'Выкупы', detail: 'Продано 10 единиц.',
  action: 'Сопоставьте с новым отчётом.' }
const draft = { ...audit, title: 'Черновики · Черновик запроса · Удержания', action: 'Текст запроса' }
const input: Insight[] = [
  scenario, audit, missing, missing,
  { ...draft, store: 'Б' }, { ...scenario, store: 'Б' }, { ...audit, store: 'Б' },
  { ...scenario, store: 'В' }, { ...scenario, store: 'В' },
  { ...fact, store: 'Г' }, { ...missing, store: undefined },
]
const result = route486(input)
check(result.length === 4 && new Set(result.map(r => r.store)).size === 4, 'Один шаг на магазин')
check(result.every(r => r.amount === null), 'Не дублировать денежные суммы')
const [a, b, c, d] = result
check(a.store === 'А' && a.status === 'hold' && a.sku === '02' && a.detail.includes(missing.detail) &&
  a.action === missing.action, 'Пробел данных важнее проверки и сценария')
check(b.store === 'Б' && b.status === 'check' && b.detail.includes('строка 42') &&
  b.action === audit.action, 'Основание из проверки, не из черновика')
check(c.status === 'model' && c.title.includes('только сценарии') && c.action.includes(scenario.action),
  'Сценарий не становится фактом')
check(d.status === 'fact' && d.detail.includes(fact.detail), 'Не выдумывать расхождение')
check(!route486([scenario, fact])[0].title.includes('только сценарии'), 'Смешанный набор')
check(route486([draft, { ...audit, group: 'Черновики' }, { ...missing, title: 'Запрос не составлен' },
  { ...missing, store: ' ' }, { ...audit, detail: '' }]).length === 0, 'Нет основания для маршрута')
check(route486([{ ...audit, detail: 'Требуется проверка.' }, audit])[0].detail.includes('строка 42'),
  'При равном статусе предпочтительно точное основание')
check(route486(result).length === 0 && audit.amount === -500n && input[0] === scenario,
  'Не строить советы из советов и не менять исходные данные')

const plain = { ...audit, detail: 'Нужна сверка акта.' }
for (const detail of ['Источник: отсутствует', 'Источник: нет', 'Основание: не указано', 'Ссылка: —']) {
  const placeholder = { ...audit, detail }
  check(routeTargets486([plain, placeholder])[0].source === plain, 'Пустой источник не даёт приоритета')
  check(routeTargets486([placeholder, audit])[0].source === audit, 'Строка документа важнее заглушки')
}
const source = { ...audit, detail: 'Источник: акт 7', group: 'План' }
const [target] = routeTargets486([plain, source, { ...source }])
check(target.source === source && target.step.detail.includes(source.detail) && target.step.amount === null,
  'Переход ведёт к выбранной строке, а не к первой с тем же магазином, SKU и заголовком')
check(!route486([{ ...fact, title: 'Экономия', amount: -500n }]).length,
  'Отрицательная сумма экономии не становится заданием')
