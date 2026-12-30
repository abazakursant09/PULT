import { formatDriverMoney as rub } from './money'

// sold включает возвраты; before — вклад до вычета совокупной потери loss.
export function limit74(sold:number, returned:number, before:bigint, loss:bigint):string {
  if (!Number.isSafeInteger(sold) || !Number.isSafeInteger(returned) ||
      sold <= 0 || returned < 0 || returned > sold)
    return 'Порог не рассчитан: сверьте продажи и возвраты одного периода.'
  if (typeof before !== 'bigint' || typeof loss !== 'bigint' || !returned || loss <= 0n)
    return 'Порог не рассчитан: нужны вклад до возвратов и фактическая потеря по возвратам.'
  if (before <= 0n)
    return 'Положительного запаса нет уже до возвратов. Порог не рассчитан.'

  const volume = BigInt(sold)
  // Среднюю потерю loss / returned не округляем даже до копейки.
  const capacity = before * BigInt(returned)
  const maximum = capacity / loss
  const units = maximum > volume ? volume : maximum
  const rate = units * 10000n / volume
  const percent = String(rate / 100n) + ',' + String(rate % 100n).padStart(2,'0')
  const balance = before - loss
  const margin = balance < 0n ? 'Дефицит: ' + rub(-balance) : 'Запас: ' + rub(balance)
  return 'Сценарий при прежних объёме, расходах и средней потере на возврат: ' +
    'без убытка до ' + units + ' из ' + sold + ' шт. (' + percent + '%, округлено вниз). ' +
    margin + ' при фактических возвратах: ' + returned + ' шт.'
}
