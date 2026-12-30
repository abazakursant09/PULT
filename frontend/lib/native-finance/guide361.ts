import type { Insight } from './types250'

const sections = [
  { label: 'Разбор', groups: ['Разбор', 'Цены', 'Реклама'] },
  { label: 'План', groups: ['План', 'Прогноз', 'Бюджет', 'Капитал', 'Стратегия', 'Решения', 'Варианты'] },
  { label: 'Товары', groups: ['Ассортимент', 'Закупки', 'Склады', 'Качество'] },
  { label: 'История и данные', groups: ['История', 'Архив', 'Данные'] },
]

export function guide361(lines: Insight[]): { label: string; groups: string[] }[] {
  // Preserve exact filter keys, including the board's empty key for ungrouped rows.
  const remaining = new Set(lines.map(line => line.group ?? ''))
  const result = []
  for (const section of sections) {
    const groups = section.groups.filter(group => remaining.delete(group))
    if (groups.length) result.push({ label: section.label, groups })
  }
  if (remaining.size) result.push({ label: 'Прочее', groups: [...remaining].sort() })
  return result
}
