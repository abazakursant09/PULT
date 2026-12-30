import type { Input67 } from './input67'
import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

export function loss67(rows: Input67[]): Insight[] {
  const result: Insight[] = []
  for (const { store, sku, period, net, sales, previous, missing } of rows) {
    if (!store.trim() || !sku.trim() || !period.trim() || missing.length ||
        typeof net !== 'bigint' || net >= 0n || typeof sales !== 'bigint' || sales <= 0n) continue

    const repeat = previous !== null && previous < 0n
    const history = previous === null ? 'Нет сопоставимого прошлого периода. Повтор не подтверждён.'
      : `Прошлый вклад при той же закупочной цене: ${rub(previous)}.`
    result.push({
      store, sku, group: 'Разбор', amount: net, status: repeat ? 'check' : 'fact',
      title: repeat ? 'Повторный минус: кандидат на пересмотр'
        : previous === null ? 'Продажи есть, вклад отрицательный' : 'Разовый минус за два периода',
      detail: `${period}. Продажи ${rub(sales)}, вклад после себестоимости ${rub(net)}. ${history}`,
      action: repeat ? 'Сверьте цену, возвраты и расходы перед решением. Не снимайте товар автоматически.'
        : previous === null ? 'Сверьте прошлый вклад при той же закупочной цене.'
        : 'Проверьте разовые удержания и возвраты за период.',
    })
  }
  return result
}
