import { formatDriverMoney as rub } from './money'
import type { Insight } from './types250'

export function cash68(cash: bigint | null, reserve: bigint | null, due: bigint | null):
  { limit: bigint | null; rows: Insight[] } {
  const group = 'Бюджет'
  const valid = (n: bigint | null): n is bigint => typeof n === 'bigint' && n >= 0n
  if (!valid(cash) || !valid(reserve) || !valid(due)) {
    const missing = [
      !valid(cash) && 'остаток денег',
      !valid(reserve) && 'резерв',
      !valid(due) && 'платежи до следующей выплаты',
    ].filter(Boolean)
    return { limit: null, rows: [{
      group, status: 'hold', amount: null, title: 'Лимит закупки не определён',
      detail: 'Проверьте: ' + missing.join(', ') + '.',
      action: 'Укажите неотрицательные суммы. Если платежей или резерва нет, укажите ноль.',
    }] }
  }

  const balance = cash - due
  const free = balance - reserve
  const limit = free > 0n ? free : 0n
  const rows: Insight[] = [{
    group, status: 'model', title: 'Лимит закупки до следующей выплаты', amount: limit,
    detail: `Деньги: ${rub(cash)}. Платежи: ${rub(due)}. Резерв: ${rub(reserve)}. На закупку: ${rub(limit)}.`,
    action: 'Не учитывайте ожидаемую выплату до поступления денег. При изменении платежей пересчитайте лимит.',
  }]
  if (balance < 0n) {
    rows.push({
      group, status: 'check', title: 'Риск кассового разрыва', amount: balance,
      detail: `На обязательные платежи не хватает ${rub(-balance)} даже без резерва.`,
      action: 'Отложите закупку. Сверьте даты платежей и согласуйте перенос до наступления срока.',
    })
  } else if (free < 0n) {
    rows.push({
      group, status: 'check', title: 'Платежи затронут резерв', amount: free,
      detail: `После платежей останется ${rub(balance)}. До резерва не хватает ${rub(-free)}.`,
      action: 'Отложите закупку до восстановления резерва.',
    })
  }
  return { limit, rows }
}
