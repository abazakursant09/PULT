import type { Finding } from './types238'

const levels: Finding['level'][] = ['confirmed', 'change', 'signal']
const kinds: Finding['kind'][] = ['shipping', 'fees', 'adloss', 'back', 'claims']
const fields: (keyof Finding)[] = ['id', 'kind', 'sku', 'level', 'amount', 'title', 'detail', 'ref', 'tab']

function text(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0
}

export function prioritize(input: Finding[]): Finding[] {
  if (!Array.isArray(input)) throw new Error('Ожидается список результатов проверки.')
  const unique = new Map<string, Finding>()
  const conflicts = new Set<string>()
  for (const item of input) {
    if (!item || !text(item.id) || !kinds.includes(item.kind) || !levels.includes(item.level) ||
        (item.sku !== null && !text(item.sku))) {
      throw new Error('Проверьте идентификатор, товар, вид и уровень результата.')
    }
    if (!text(item.title) || !text(item.detail) || !text(item.ref)) {
      throw new Error('Укажите заголовок, описание и источник подтверждения.')
    }
    const unpriced=item.kind==='claims'&&item.level==='signal'&&item.amount===0
    if (!unpriced&&(!Number.isSafeInteger(item.amount) || item.amount <= 0)) {
      throw new Error('Сумма должна быть положительным целым числом копеек в безопасном диапазоне.')
    }
    if (!Number.isInteger(item.tab) || item.tab < 1 || item.tab > 7) {
      throw new Error('Укажите номер вкладки от 1 до 7.')
    }
    if (conflicts.has(item.id)) continue
    const previous = unique.get(item.id)
    if (!previous) {
      unique.set(item.id, item)
    } else if (fields.some(field => previous[field] !== item[field])) {
      unique.delete(item.id)
      conflicts.add(item.id)
    }
  }
  return [...unique.values()].sort((a, b) =>
    levels.indexOf(a.level) - levels.indexOf(b.level) ||
    b.amount - a.amount ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}
