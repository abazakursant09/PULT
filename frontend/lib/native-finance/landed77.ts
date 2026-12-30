import { formatDriverMoney as rub, roundDriverDivision } from './money'
import type { Supply77 } from './suppliers77'
import type { Insight } from './types250'

export function landed77(rows: Supply77[], store: string): Insight[] {
  const latest = new Map<string, string>()
  for (const { sku, period } of rows) {
    if (period > (latest.get(sku) ?? '')) latest.set(sku, period)
  }

  const result: Insight[] = []
  for (const row of rows) {
    const { sku, period, supplier, lot, price, units, short, defects, freight, credit, loss } = row
    if (period !== latest.get(sku)) continue
    const scope = { store, sku, group: 'Разбор', title: 'Цена годной единицы · ' + supplier + ' · партия ' + lot }
    const refs = [...new Set(row.refs.map(s => s.trim()).filter(Boolean))]
    const source = refs.length ? ' Источник: ' + refs.join('; ') : ''
    if (![price, units, short, defects, freight, credit].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Number.isSafeInteger(loss) || units < 1 || short > units - defects) {
      result.push({ ...scope, status: 'hold', amount: null,
        detail: period + ' · Не сходятся количества или суммы партии.' + source,
        action: 'Сверьте накладную, акт приёмки, доставку, компенсацию и потери на возвратах.' })
      continue
    }
    const good = units - short - defects
    const invoice = BigInt(price) * BigInt(units)
    const total = invoice + BigInt(freight) - BigInt(credit) + BigInt(loss)
    const detail = period + ' · По накладной: ' + units + ' шт. × ' + rub(BigInt(price)) + ' = ' + rub(invoice) +
      '. Недостача: ' + short + ', брак: ' + defects + ', годных: ' + good + ' шт.' +
      ' Доставка: ' + rub(BigInt(freight)) + '. Вычтена компенсация приёмки: ' + rub(BigInt(credit)) +
      '. Чистые потери на возвратах: ' + rub(BigInt(loss)) + '. Итого по партии: ' + rub(total) + '.'
    if (!good) {
      result.push({ ...scope, status: 'hold', amount: null, detail: detail + source,
        action: 'Годных единиц нет. Сверьте акт приёмки и возмещение по партии.' })
      continue
    }
    const amount = roundDriverDivision(total, BigInt(good))
    result.push({ ...scope, status: 'fact', amount,
      detail: detail + ' За годную единицу: ' + rub(amount) + '.' + source,
      action: total < 0n ? 'Сверьте превышение возмещений над расходами по партии.'
        : 'Сравните партии по цене годной единицы. Доставку и потери повторно не прибавляйте.' })
  }
  return result
}
