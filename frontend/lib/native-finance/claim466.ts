import { formatDriverMoney } from './money'
import type { Insight } from './types250'

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function sourced(detail: string): boolean {
  const source = /(?:^|[\s·])(?:источник(?:и)?|основание|ссылка)\s*:\s*([^\n;·]*)/i.exec(detail)
  if (source) {
    const ref = source[1].trim().replace(/[. ]+$/, '')
    return /строк(?:а|и|у)\s*№?\s*[1-9]\d*/i.test(ref)
  }
  return /(?:^|\s)строк(?:а|и|у)\s*№?\s*[1-9]\d*/i.test(detail)
}

// Input is the original charges461 output, not the combined dashboard.
export function claim466(rows: Insight[]): Insight[] {
  const groups = new Map<string, Insight[]>()
  for (const row of rows) {
    if (row.status !== 'check') continue
    const key = JSON.stringify([text(row.store), text(row.sku), text(row.title)])
    const group = groups.get(key) ?? []
    group.push(row)
    groups.set(key, group)
  }

  const result: Insight[] = []
  for (const group of groups.values()) {
    const row = group[0]
    const { store, sku, amount } = row
    const title = text(row.title), detail = text(row.detail)
    const conflict = group.some(r => r.amount !== amount || r.detail !== row.detail ||
      r.store !== store || r.sku !== sku || r.title !== row.title)
    if (conflict || !text(store) || !text(sku) || !title || !sourced(detail) ||
        typeof amount !== 'bigint' || amount <= 0n) {
      result.push({ store, sku, status: 'hold', amount: null, title: 'Запрос не составлен',
        detail: conflict ? 'Для одного начисления получены разные данные.' : 'Недостаточно данных для сверки начисления.',
        action: 'Сверьте магазин, SKU, вид начисления, сумму и ссылку на исходную строку отчёта.' })
      continue
    }
    result.push({
      store, sku, status: 'check', amount: null, title: 'Черновик запроса · ' + title,
      detail: [
        'Просим проверить начисление «' + title + '». Магазин: ' + store + '. SKU: ' + sku + '.',
        'Сумма для сверки: ' + formatDriverMoney(amount) + ' в каждой строке. Это не требование о возврате.',
        detail,
        'Укажите, пожалуйста, операции, тариф и базу расчёта с учётом сторно. Если есть ошибка, сообщите порядок корректировки.',
      ].join('\n'),
      action: 'Сверьте реквизиты и приложите указанные строки отчёта. Черновик не отправлен.',
    })
  }
  return result
}
