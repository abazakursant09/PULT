import { guide361 } from './guide361'
import type { Insight } from './types250'

function line(group?: string): Insight {
  return { group, title: 'Тест', detail: 'Основание', action: 'Сверить', status: 'fact', amount: 1n }
}

const legacy = [
  'Данные', 'Варианты', 'История', 'Решения', 'Цены', 'Реклама', 'Закупки', 'Качество',
  'Капитал', 'Стратегия', 'Прогноз', 'Склады', 'Бюджет', 'Разбор', 'План', 'Архив', 'Ассортимент',
]
const lines = legacy.map(line)
const guide = guide361(lines)
if (guide.length !== 4 || guide[0].label !== 'Разбор' || guide[0].groups[0] !== 'Разбор' ||
    guide[1].label !== 'План' || guide[1].groups[0] !== 'План' ||
    guide.some(section => section.label === 'Прочее' || !section.groups.length)) {
  throw Error('Нарушена структура основных рубрик')
}
const keys = guide.flatMap(section => section.groups)
if (keys.length !== legacy.length || legacy.some(key => !keys.includes(key))) {
  throw Error('Потеря или повтор старой группы')
}
const mixed = [...lines, line('Я'), line('А'), line('Я'), line('План'), line('__proto__'), line()]
const before = mixed.map(l => l.group)
const full = guide361(mixed)
if (full.length !== 5 || full[4].label !== 'Прочее' ||
    JSON.stringify(full[4].groups) !== JSON.stringify(['', '__proto__', 'А', 'Я'])) {
  throw Error('Неизвестные группы должны остаться доступными')
}
if (JSON.stringify(full) !== JSON.stringify(guide361([...mixed].reverse())) ||
    JSON.stringify(before) !== JSON.stringify(mixed.map(l => l.group))) {
  throw Error('Порядок нестабилен или изменён входной массив')
}
full[0].groups.length = 0
if (guide361(lines)[0].groups[0] !== 'Разбор' || guide361([]).length ||
    guide361([line('Склады'), line('Склады')]).length !== 1) {
  throw Error('Пустые рубрики или общее состояние между вызовами')
}
