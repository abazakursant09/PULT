import type { Snapshot } from './home236'
import type { PulseShop } from './types'
import type { Row236 } from './types236'

type Verdict = { title: string; amount: number | null; detail: string }

function unavailable(detail: string): Verdict {
  return { title: 'Результат недоступен', amount: null, detail }
}

export function verdict(shops: PulseShop[], values: Record<string, Row236[]>,
  s: Snapshot | null, blocked: boolean): Verdict {
  if (blocked) return unavailable('Устраните конфликты в отчётах перед расчётом.')
  if (!shops.length) return unavailable('Нет данных магазинов для расчёта.')

  const [previous, period] = shops[0].periods
  const seen = new Set<string>()
  let total = 0n
  for (const shop of shops) {
    if (!shop.id.trim() || seen.has(shop.id)) return unavailable('Проверьте идентификаторы магазинов.')
    seen.add(shop.id)
    if (!previous?.trim() || !period?.trim() || previous === period || shop.periods.length !== 2 ||
        shop.periods[0] !== previous || shop.periods[1] !== period) {
      return unavailable('Нужен общий отчётный период для всех магазинов.')
    }
    const basis = shop.profitBasis
    const rows = values[shop.id]
    if (shop.partial || !basis?.length || !Array.isArray(rows) || rows.length !== basis.length) {
      return unavailable('Нужны полные данные по всем товарам каждого магазина.')
    }
    const unmatched = new Set(basis)
    for (const row of rows) {
      if (!unmatched.delete(row.item) || row.ready !== true || row.item.direct ||
          typeof row.after !== 'bigint') {
        return unavailable('Сверьте товары и затраты по каждой строке без повторов и пропусков.')
      }
      total += row.after
    }
  }
  const contribution = Number(total)
  if (!Number.isSafeInteger(contribution)) return unavailable('Вклад превышает предел точного расчёта.')
  if (s && s.period === period && s.net !== null && Number.isSafeInteger(s.net) && !s.missing.length) {
    return { title: 'Подтверждённая чистая прибыль', amount: s.net,
      detail: 'Период: ' + period + '. Учтены затраты по товарам, постоянные расходы и налог.' }
  }
  return { title: 'Предварительный вклад товаров', amount: contribution,
    detail: 'Период: ' + period + '. Это не чистая прибыль. Сверьте постоянные расходы и налог за этот период.' }
}
