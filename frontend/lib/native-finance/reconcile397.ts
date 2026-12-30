import { merge336 } from './merge336'
import { source350 } from './source350'
import type { Context, Insight } from './types250'

const required: Record<string, string[]> = {
  wildberries: ['Сводка WB', 'Детализация WB'],
  ozon: ['Начисления Ozon'],
  yandex: ['Заказы ЯМ', 'Взаиморасчёты ЯМ', 'Стоимость услуг ЯМ'],
}

export function reconcile397(ctx: Context): Insight[] {
  const result: Insight[] = []
  for (const shop of ctx.shops) {
    const scope = { group: 'Сверка', store: shop.id }
    const one = { ...ctx, shops: [shop] }
    const { forms, source350: raw } = shop as typeof shop & {
      forms?: Record<string, string[]>; source350?: unknown[]
    }
    const records = source350(one)
    const ids = (values: (string | undefined)[]) =>
      new Set(values.flatMap(v => typeof v === 'string' && v.trim() ? [v.trim()] : []))
    const partial = shop.partial?.rows ?? []
    const limited = ids(partial.map(r => r.sku))
    const facts = ids(records.filter(r => r.status === 'fact').map(r => r.sku))
    const source = ids(records.map(r => r.sku))
    const all = new Set([...source, ...limited])
    const issues = merge336(one)
    const hold = records.find(r => r.status === 'hold')
    const check = records.find(r => r.status === 'check')
    const missing: string[] = []
    for (const period of shop.periods) {
      const names = forms?.[period]
      const available = Array.isArray(names) ? ids(names) : new Set<string>()
      const absent = (required[shop.market] ?? []).filter(name => !available.has(name))
      if (!available.size || absent.length) missing.push(period + ': ' + (absent.join(', ') || 'список форм'))
    }
    // source350 may contain subtotals, individual charges and checks for the same SKU.
    // No transaction keys or comparable article keys are available there.
    const invalid = raw != null && (!Array.isArray(raw) || raw.length !== records.length)
    const partialRow = partial.find(r => r.missing?.length) ?? partial[0]
    const lineHold = issues.find(r => r.status === 'hold')
    const need = shop.periods.length !== 2 ? 'Укажите два отчётных периода магазина.'
      : missing.length ? 'Запросите форму за ' + missing[0] + '.'
      : invalid ? 'Сверьте обязательные поля и суммы исходных строк XLSX.'
      : hold ? hold.action
      : partialRow ? 'SKU ' + partialRow.sku + ' за ' + shop.partial?.period + ': ' +
        (partialRow.missing.map(s=>s.trim().replace(/[.;]+$/, '')).filter(Boolean).join('. ') || 'Добавьте детализацию реализации и затрат') + '.'
      : lineHold ? lineHold.action
      : !source.size ? 'Добавьте детализацию отчёта с артикулами и ссылками на операции.'
      : !shop.lines.length ? 'Добавьте строки начислений за оба периода со ссылками на отчёт.'
      : null
    const detail = [
      'Уникальных SKU в доступных источниках: ' + all.size + '; с фактами: ' + facts.size +
        '; с неполными данными: ' + limited.size + '. Группы могут пересекаться.',
      'Формы по перечню: ' + (shop.periods.length - missing.length) + ' из ' + shop.periods.length +
        ' периодов. Строк сравнения: ' + shop.lines.length + '.',
      hold && hold.title + ': ' + hold.detail,
      check && check.title + ': ' + check.detail,
      'Полнота не подтверждена. Вложенные суммы не складывались.',
    ].filter(Boolean).join(' ')
    result.push({
      ...scope, title: 'Сверка источников · ' + shop.label, amount: null, detail,
      status: need ? 'hold' : check || issues.length ? 'check' : 'fact',
      action: need ?? check?.action ?? issues[0]?.action ??
        'Сверьте перечень SKU с реестром продаж и номера операций с первичными документами.',
    })
    for (const issue of issues) result.push({ ...issue, ...scope })
  }
  return result
}
