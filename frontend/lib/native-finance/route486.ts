import type { Insight } from './types250'
import { excluded481 } from './queue481'

const priority = { hold: 3, check: 2, model: 1, fact: 0 }
const group = 'Следующий шаг'

function rank(line: Insight): number {
  const ref = /(?:источники?|основание|ссылка)\s*:\s*([^\n;·]*)/i.exec(line.detail)?.[1].trim()
  const source = /строк[аиу]\s*№?\s*[1-9]\d*/i.test(line.detail) ||
    (!!ref && /[а-яёa-z0-9]/i.test(ref) && !/^(?:отсутств|нет(?:\s|[.,!]|$)|не\s+(?:указ|предостав|найден|подтвержд)|null|undefined)/i.test(ref))
  return priority[line.status] * 4 + (source ? 2 : 0) + (line.sku?.trim() ? 1 : 0)
}

export function routeTargets486(lines: Insight[]) {
  const shops = new Map<string, { best: Insight; onlyModels: boolean }>()
  for (const line of lines) {
    const store = line.store?.trim()
    if (!store || excluded481(line)) continue
    const current = shops.get(store)
    if (!current) shops.set(store, { best: line, onlyModels: line.status === 'model' })
    else {
      if (line.status !== 'model') current.onlyModels = false
      if (rank(line) > rank(current.best)) current.best = line
    }
  }

  return Array.from(shops, ([store, { best, onlyModels }]) => {
    const { status, sku } = best
    const title = {
      hold: 'Сначала восполните данные',
      check: 'Проверьте расхождение',
      model: onlyModels ? 'Есть только сценарии' : 'Проверьте условия сценария',
      fact: 'Сверьте следующий отчёт',
    }[status]
    const step: Insight = {
      group, store, sku, status, amount: null, title,
      detail: [sku ? 'SKU ' + sku : '', best.title, best.detail].filter(Boolean).join(' · '),
      action: status === 'model'
        ? 'Сначала проверьте допущения: это не фактический результат. ' + best.action
        : best.action,
    }
    return { step, source: best }
  })
}

export function route486(lines: Insight[]): Insight[] {
  return routeTargets486(lines).map(({ step }) => step)
}
