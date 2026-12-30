import type { Econ82 } from './economy82'
import type { Option84 } from './options84'
import type { Insight } from './types250'
import { formatDriverMoney as rub } from './money'

// Same SKU, period and exposure size. Both margins are in kopecks after
// non-ad costs, BEFORE advertising. The upper bound is for a pause stress test.
export type Ad84 = {
  sku: string; period: string; barcode: string | null; pack: number | null
  spend: number; linkedQty: number; controlQty: number; controlSpend: number
  linked: boolean; comparable: boolean; marginVerified: boolean
  margin: number; controlMargin: number; upperIncrement?: number | null
  refs: string[]
}

const count = (n: number) => Number.isSafeInteger(n) && n >= 0
function assess(r: Econ82 & { ad84?: Ad84 }) {
  const a = r.ad84
  const gaps: string[] = []
  if (r.ads === null || !count(r.ads) || !r.ads || !r.refs.some(s => s.trim()))
    gaps.push('подтверждённый расход на рекламу по SKU')
  if (!a || a.linked !== true || !count(a.linkedQty) || !a.linkedQty ||
      r.qty === null || !count(r.qty) || a.linkedQty > r.qty)
    gaps.push('связь рекламы с выкупами')
  if (!a || a.comparable !== true || a.controlSpend !== 0 || !count(a.controlQty))
    gaps.push('сопоставимая контрольная группа без рекламы')
  if (!a || a.marginVerified !== true || !Number.isSafeInteger(a.margin) || !Number.isSafeInteger(a.controlMargin))
    gaps.push('маржа обеих групп до рекламы после прочих расходов')
  if (a && (a.sku !== r.sku || a.period !== r.period || a.barcode !== r.barcode || a.pack !== r.pack ||
      a.spend !== r.ads || !a.refs?.some(s => s.trim())))
    gaps.push('совпадение товара, периода и полного расхода с документами теста')
  if (!a || gaps.length) return { missing: gaps.join('; ') }
  const increment = BigInt(a.margin) - BigInt(a.controlMargin)
  return { evidence: a, increment, effect: increment - BigInt(a.spend) }
}

export function adsOption84(r: Econ82): Option84 | null {
  const test = assess(r)
  if (!test.evidence || test.effect >= 0n) return null
  const { upperIncrement, spend } = test.evidence
  if (upperIncrement == null || !Number.isSafeInteger(upperIncrement) ||
      BigInt(upperIncrement) < test.increment) return null
  return { label: 'Пауза рекламы', effect: -test.effect, stress: BigInt(spend) - BigInt(upperIncrement),
    capital: 0n, action: 'Проверьте паузу на сопоставимой группе. Сравните потерю маржи с экономией рекламы.' }
}

export function ads84(rows: Econ82[], store: string): Insight[] {
  const [current, previous] = [...new Set(rows.map(r => r.period))].sort().reverse()
  const groups = new Map<string, Econ82[]>()
  for (const row of rows) {
    if (row.period !== current && row.period !== previous) continue
    const group = groups.get(row.sku) ?? []
    group.push(row)
    groups.set(row.sku, group)
  }
  const result: Insight[] = []
  for (const [sku, group] of groups) {
    const now = group.filter(r => r.period === current)
    if (!now.length) continue
    const prior = group.filter(r => r.period === previous)
    const r = now[0]
    const scope = { store, sku, group: 'Разбор', amount: null, title: 'Дополнительная прибыль рекламы' }
    const test = assess(r)
    const changed = prior.some(p => p.barcode !== r.barcode || p.pack !== r.pack)
    const duplicate = now.length > 1 || prior.length > 1
    const refs = [...new Set([...(changed || duplicate ? group : now).flatMap(x => x.refs),
      ...(test.evidence?.refs ?? [])].map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    const spend = now.length === 1 && r.ads !== null && count(r.ads) ? rub(BigInt(r.ads)) : 'не подтверждён'
    const prefix = current + ' · Расход на рекламу: ' + spend + '. '
    if (duplicate || changed || !test.evidence) {
      result.push({ ...scope, status: 'hold', detail: prefix + 'Отдача не установлена. Лимит не доказывает прибыль.' + source,
        action: duplicate ? 'Сверьте повторные строки SKU за один период.' :
          changed ? 'Изменились штрихкод или упаковка. Проверьте, что сравнивается один товар.' :
          'Нужны: ' + test.missing + '.' })
      continue
    }
    const a = test.evidence
    result.push({ ...scope, status: 'model',
      detail: prefix + 'Выкупы: с рекламой ' + a.linkedQty + ', в контроле без рекламы ' + a.controlQty +
        '. Маржа до рекламы: ' + rub(BigInt(a.margin)) + ' против ' + rub(BigInt(a.controlMargin)) +
        '. Разница маржи ' + rub(test.increment, true) + ' минус расход = ' + rub(test.effect, true) +
        '. Оценка только для условий теста, к текущей прибыли не прибавлять.' + source,
      action: test.effect < 0n ? 'Проверьте паузу: дополнительная маржа не покрыла рекламу.' :
        test.effect === 0n ? 'Расход окупился без прироста прибыли. Проверьте результат повторно.' :
        'Повторите тест перед увеличением бюджета. Рост расхода не гарантирует такой же отдачи.' })
  }
  return result
}
