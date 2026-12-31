import type { Month80, Run80 } from './business80'
import type { Insight } from './types250'
import { roundDriverDivision } from './money'

function calculate(months: Month80[]) {
  if (months.length < 24) return null
  const history = months.slice(-24)
  let previous = -1
  const samples: {units:bigint;days:bigint}[] = []
  for (const m of history) {
    if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(m.month)) return null
    const [year, month] = m.month.split('-').map(Number)
    const index = year * 12 + month - 1
    if (!year || (previous !== -1 && index !== previous + 1)) return null
    previous = index
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    const calendar = month === 2 ? (leap ? 29 : 28) : [4, 6, 9, 11].includes(month) ? 30 : 31
    if (m.days !== calendar || ![m.sales, m.out, m.promoDays, m.promo].every(n => Number.isSafeInteger(n) && n >= 0) ||
        m.out + m.promoDays >= calendar || m.promo > m.sales || (!m.promoDays && m.promo)) return null
    samples.push({ units: BigInt(m.sales - m.promo), days: BigInt(calendar - m.out - m.promoDays) })
  }

  // Each 12-month window starts with the calendar month being forecast.
  // Normalize within each window so that a higher-volume year has no extra vote.
  const ratios = [0, 12].map(start => {
    const year = samples.slice(start, start + 12)
    const sales = year.reduce((sum, s) => sum + s.units, 0n)
    const days = year.reduce((sum, s) => sum + s.days, 0n)
    return { numerator: year[0].units * days, denominator: year[0].days * sales }
  })
  const [a, b] = ratios
  if (!a.denominator || !b.denominator) return null
  const factor = roundDriverDivision(50n * (a.numerator * b.denominator + b.numerator * a.denominator),
    a.denominator * b.denominator)
  const next = String(Math.floor((previous + 1) / 12)).padStart(4, '0') + '-' +
    String((previous + 1) % 12 + 1).padStart(2, '0')
  return { factor: Number(factor), next, history, samples }
}

export function factor80(months: Month80[]): number | null {
  return calculate(months)?.factor ?? null
}

export function season80(run: Run80): Insight[] {
  return run.lines.map(({ store, sku, market, months, refs }): Insight => {
    const scope = { store, sku, group: 'Разбор', amount: null }
    const sources = [...new Set([...refs, ...months.slice(-24).flatMap(m => m.refs)].map(s => s.trim()).filter(Boolean))]
    const source = sources.length ? ' Источник: ' + sources.join('; ') : ''
    const result = calculate(months)
    if (!result) return { ...scope, status: 'hold', title: market + ' · сезонность не рассчитана',
      detail: 'Нет двух сопоставимых годовых периодов для ' + sku + '.' + source,
      action: 'Сверьте 24 полных месяца подряд, дни без товара, дни акций и продажи по акциям. Нужны обычные дни в каждом месяце и продажи в каждом году.' }
    const { factor, next, history, samples } = result
    const evidence = [0, 12].map(i => history[i].month + ': ' + samples[i].units +
      ' шт. за ' + samples[i].days + ' дн.').join('; ')
    return { ...scope, status: 'model', title: market + ' · сезонность на ' + next + ': ' + factor + '%',
      detail: evidence + '. Без акций и дней отсутствия товара. Индекс — среднее двух отношений дневных продаж месяца к средним за свой год.' + source,
      action: 'Для сценария на ' + next + ' умножьте обычные дневные продажи на ' + factor +
        '%. 100% — без изменения. Два наблюдения не гарантируют повторения спроса.' }
  })
}
