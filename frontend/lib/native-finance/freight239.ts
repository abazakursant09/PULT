import { review } from './director'
import { formatDriverMoney as money } from './money'
import type { Row236 } from './types236'
import type { Choice } from './types239'

export function freight(row: Row236): Choice | null {
  const { item, ready, cost, after } = row
  if (!ready || item.direct || cost == null || cost < 0n) return null
  const [previous, current] = item.pair
  if (item.pair.some(p => p.refunds !== 0 || p.previous !== 0 || p.current !== 0 ||
      ![p.qty, p.delivery, p.sales, p.fee, p.ads].every(Number.isSafeInteger))) return null
  if (current.qty <= 0 || current.sales <= 0 || current.delivery < 0 || previous.delivery < 0) return null

  const available = after + BigInt(current.delivery)
  const target = available < 0n ? null : available / BigInt(current.qty)
  const model = review({ ...row, factors: {} })?.options.find(option => option.kind === 'delivery')
  const gain = model?.gain ?? null
  const title = target === null ? 'Проверьте дефицит до расходов на доставку' : 'Сверьте логистику на проданную единицу'
  let detail = target === null
    ? 'Даже без доставки дефицит составит ' + money(-available) + '. Проверьте цену и себестоимость.'
    : 'Для неотрицательного вклада тратьте на доставку не более ' + money(target) + ' на единицу.'
  if (model) {
    detail += ' При том же объёме (' + current.qty + ' ед.) и прежних расходах на единицу доставка составила бы ' +
      money(model.target) + ', вклад вырос бы на ' + money(model.gain) + '.'
    const balance = after + model.gain
    if (balance < 0n) detail += ' Останется убыток ' + money(-balance) + '.'
  }
  return { kind: 'freight', title, detail, gain, target }
}
