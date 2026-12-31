import type { Action236 } from './types236'

const titles = new Intl.Collator('ru')

function compare(a: Action236, b: Action236): number {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  if (a.amount !== b.amount) {
    if (a.amount === null) return 1
    if (b.amount === null) return -1
    return a.amount > b.amount ? -1 : 1
  }
  return titles.compare(a.title, b.title)
}

export function rank(actions: Action236[]): Action236[] {
  if (!Array.isArray(actions)) throw new Error('Ожидался список действий.')
  for (const action of actions) {
    if (!action || typeof action.id !== 'string' || !action.id.trim() ||
        typeof action.title !== 'string' || !action.title.trim() || typeof action.detail !== 'string') {
      throw new Error('Проверьте идентификатор, заголовок и описание действия.')
    }
    if (!Number.isInteger(action.tab) || action.tab < 0 || action.tab > 7) {
      throw new Error('Номер вкладки должен быть целым числом от 0 до 7.')
    }
    if (!Number.isFinite(action.priority)) throw new Error('Некорректный приоритет действия.')
    if (action.amount !== null && !Number.isSafeInteger(action.amount)) {
      throw new Error('Укажите сумму в целых копейках в пределах точности расчёта.')
    }
  }

  const seen = new Set<string>()
  const result: Action236[] = []
  for (const action of [...actions].sort(compare)) {
    if (seen.has(action.id)) continue
    seen.add(action.id)
    result.push({ ...action })
    if (result.length === 3) break
  }
  return result
}
