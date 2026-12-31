import { review } from './director'
import { formatDriverMoney as money } from './money'
import type { Row236 } from './types236'
import type { Choice } from './types239'

export function budget(row: Row236): Choice | null {
  const { item, ready, cost, after } = row
  if (!ready || item.direct || cost == null || cost < 0n) return null
  for (const period of item.pair) {
    if (period.refunds !== 0 || period.previous !== 0 || period.current !== 0 ||
        !Number.isSafeInteger(period.qty) || period.qty <= 0 ||
        !Number.isSafeInteger(period.sales) || period.sales <= 0 ||
        !Number.isSafeInteger(period.ads) || period.ads < 0 ||
        !Number.isSafeInteger(period.fee)) return null
  }

  const report = review({ ...row, factors: {} })
  if (!report || report.cap === null) return null
  const target = report.cap < 0n ? null : report.cap
  const prior = report.options.find(option => option.kind === 'ads')
  const gain = prior?.gain ?? null
  const limit = target === null
    ? `Даже без рекламы убыток составит ${money(-report.cap)}. Проверьте цену и себестоимость.`
    : `Чтобы вклад товара не стал отрицательным, тратьте на рекламу не более ${money(target)} за период.`
  const comparison = prior
    ? ` При прежних расходах на единицу бюджет составит ${money(prior.target)}, возможная экономия — ${money(prior.gain)}.`
    : ''
  return {
    kind: 'ads', target, gain,
    title: target === null ? 'Безубыточность невозможна даже без рекламы'
      : after < 0n ? 'Снизьте рекламный бюджет' : 'Проверьте лимит расходов на рекламу',
    detail: `Сейчас на рекламу потрачено ${money(BigInt(item.pair[1].ads))}. ${limit}${comparison} Расчёт при неизменных продажах и прочих расходах.`,
  }
}
